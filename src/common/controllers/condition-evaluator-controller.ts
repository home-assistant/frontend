import type { ReactiveControllerHost } from "@lit/reactive-element/reactive-controller";
import type { Connection, UnsubscribeFunc } from "home-assistant-js-websocket";
import { subscribeCondition } from "../../data/automation";
import {
  configContext,
  connectionContext,
  entityStatesHubContext,
  internationalizationContext,
  registriesContext,
} from "../../data/context";
import type {
  Condition,
  ConditionContext,
  ConditionHass,
  VisibilityCondition,
} from "../../panels/lovelace/common/validate-condition";
import { checkConditionsMet } from "../../panels/lovelace/common/validate-condition";
import type { EntityStatesHub } from "../../state/entity-states-hub";
import type {
  HomeAssistantConfig,
  HomeAssistantInternationalization,
  HomeAssistantRegistries,
} from "../../types";
import { consumeContext, ContextController } from "../decorators/consume";
import type { LocalizeFunc } from "../translations/localize";
import type { ConditionStateReads } from "../condition/extract";
import { extractConditionStateReads } from "../condition/extract";
import { observeConditionChanges } from "../condition/listeners";
import { subscribeConditionStateReads } from "../condition/subscribe-state-reads";
import { isPureClientCondition } from "../condition/translate";
import type {
  ClientConditionEvaluator,
  ServerConditionResults,
  SplitConditionTree,
} from "../condition/split";
import { splitConditionTree } from "../condition/split";
import { getWsErrorMessage } from "../../util/ws-error";

/** `unknown` until a server subtree reports. */
export type ConditionEvaluation = "visible" | "hidden" | "unknown";

export interface ConditionEvaluatorOptions {
  onResult: (result: ConditionEvaluation, error?: string) => void;
  /** Wait this long before (re)opening subscriptions after the tree changes. */
  resubscribeDelay?: number;
}

const DEFAULT_RESUBSCRIBE_DELAY = 50;

const firstDefined = (
  values: Record<string, string | undefined>
): string | undefined => Object.values(values).find((value) => !!value);

/**
 * Live evaluation of a visibility tree: `subscribe_condition` for server
 * subtrees, local checks for screen/user/time/etc. Call {@link observe} and
 * {@link setInputs} when inputs change. Result stays `unknown` until server
 * replies so nothing flashes.
 */
export class ConditionEvaluator {
  private readonly _onResult: ConditionEvaluatorOptions["onResult"];

  private readonly _resubscribeDelay: number;

  private _conditions?: VisibilityCondition[];

  private _conditionHass?: ConditionHass;

  private _connection?: Connection;

  private _localize?: LocalizeFunc;

  private _getContext?: () => ConditionContext;

  private _connected = false;

  // Value of the live tree vs the tree a pending resubscribe will switch to.
  // Compared by content so a new array each render does not churn subscriptions.
  // `undefined` is a real signature, so pending work uses `_hasPendingResubscribe`.
  private _subscribedSignature?: string;

  private _pendingSignature?: string;

  private _hasPendingResubscribe = false;

  // Resubscribe if the connection is replaced even when the tree is unchanged.
  private _subscribedConnection?: Connection;

  // Skip JSON.stringify when the same array is observed again.
  private _lastConditionsRef?: VisibilityCondition[];

  private _lastSignature?: string;

  private _split?: SplitConditionTree;

  private _serverResults: ServerConditionResults = {};

  private _subtreeErrors: Record<string, string | undefined> = {};

  // Template errors from core that still produced a result. Shown in editors,
  // but they do not force hidden.
  private _subtreeTemplateErrors: Record<string, string | undefined> = {};

  private _subscriptions: Promise<UnsubscribeFunc>[] = [];

  private _listeners: (() => void)[] = [];

  // Ignore callbacks from a torn-down generation.
  private _generation = 0;

  private _resubscribeTimeout?: ReturnType<typeof setTimeout>;

  private _result: ConditionEvaluation = "unknown";

  private _error?: string;

  private _notifiedResult?: ConditionEvaluation;

  private _notifiedError?: string;

  constructor(options: ConditionEvaluatorOptions) {
    this._onResult = options.onResult;
    this._resubscribeDelay =
      options.resubscribeDelay ?? DEFAULT_RESUBSCRIBE_DELAY;
  }

  public get result(): ConditionEvaluation {
    return this._result;
  }

  public get error(): string | undefined {
    return this._error;
  }

  /**
   * Update the tree. Resubscribes only when its content changes.
   */
  public observe(
    conditions: VisibilityCondition[] | undefined,
    getContext?: () => ConditionContext
  ): void {
    this._conditions = conditions;
    this._getContext = getContext;
    this._sync();
  }

  /**
   * Update what client conditions read and where server subtrees subscribe.
   * Resubscribes only when the connection is replaced.
   */
  public setInputs(
    conditionHass: ConditionHass | undefined,
    connection: Connection | undefined,
    localize: LocalizeFunc | undefined
  ): void {
    this._conditionHass = conditionHass;
    this._connection = connection;
    this._localize = localize;
    this._sync();
  }

  public connect(): void {
    this._connected = true;
    this._sync();
  }

  public disconnect(): void {
    this._connected = false;
    this._teardown();
    // Subscriptions are gone; don't keep showing a stale result.
    this._notifiedResult = undefined;
    this._notifiedError = undefined;
    this._setResult("unknown", undefined);
  }

  private _signatureOf(
    conditions: VisibilityCondition[] | undefined
  ): string | undefined {
    if (conditions === undefined) {
      return undefined;
    }
    if (conditions === this._lastConditionsRef) {
      return this._lastSignature;
    }
    this._lastConditionsRef = conditions;
    // JSON turns ±Infinity into null; append them so `.inf` bound flips resubscribe.
    const nonFinite: string[] = [];
    const json = JSON.stringify(conditions, (_key, value) => {
      if (typeof value === "number" && !isFinite(value)) {
        nonFinite.push(String(value));
      }
      return value;
    });
    this._lastSignature = nonFinite.length
      ? `${json}|${nonFinite.join(",")}`
      : json;
    return this._lastSignature;
  }

  private _sync(): void {
    if (!this._connected) {
      return;
    }
    const signature = this._signatureOf(this._conditions);
    // Resubscribe when the tree content or the connection changed.
    const targetSignature = this._hasPendingResubscribe
      ? this._pendingSignature
      : this._subscribedSignature;
    const connectionReplaced =
      this._subscribedConnection !== undefined &&
      this._connection !== undefined &&
      this._connection !== this._subscribedConnection;
    if (signature !== targetSignature || connectionReplaced) {
      // Drop the old subscriptions immediately so their result can't leak through.
      this._teardown();
      this._hasPendingResubscribe = true;
      this._pendingSignature = signature;
      if (
        this._conditions === undefined ||
        this._conditions.every(isPureClientCondition)
      ) {
        // All client-side; no server subscription to debounce.
        this._subscribe();
        return;
      }
      this._scheduleResubscribe();
    }
    // Keep client leaves live. Pending resubscribe has no split → `unknown`.
    this._recompute();
  }

  private _scheduleResubscribe(): void {
    if (this._resubscribeTimeout !== undefined) {
      clearTimeout(this._resubscribeTimeout);
    }
    this._resubscribeTimeout = setTimeout(() => {
      this._resubscribeTimeout = undefined;
      this._subscribe();
    }, this._resubscribeDelay);
  }

  private _subscribe(): void {
    this._teardown();

    const conditions = this._conditions;
    const conditionHass = this._conditionHass;
    const connection = this._connection;
    this._pendingSignature = undefined;
    this._hasPendingResubscribe = false;

    if (!conditions || !conditionHass || !connection) {
      // Don't mark subscribed yet; inputs often arrive after connect.
      this._setResult("unknown", undefined);
      return;
    }
    this._subscribedSignature = this._signatureOf(conditions);

    const split = splitConditionTree(conditions);
    this._split = split;

    const generation = this._generation;
    this._subscribedConnection = connection;

    for (const subtree of split.serverSubtrees) {
      this._serverResults[subtree.id] = undefined;
      const subscription = subscribeCondition(
        connection,
        (message) => {
          if (generation !== this._generation) {
            return;
          }
          if (message.error !== undefined) {
            this._serverResults[subtree.id] = undefined;
            this._subtreeErrors[subtree.id] =
              typeof message.error === "string"
                ? message.error
                : message.error.message;
          } else {
            this._serverResults[subtree.id] = message.result;
            this._subtreeErrors[subtree.id] = undefined;
          }
          this._subtreeTemplateErrors[subtree.id] = message.template_errors
            ?.length
            ? message.template_errors.join("\n")
            : undefined;
          this._recompute();
        },
        subtree.coreCondition
      );
      subscription.catch((err: unknown) => {
        if (generation !== this._generation) {
          return;
        }
        this._serverResults[subtree.id] = undefined;
        this._subtreeErrors[subtree.id] =
          getWsErrorMessage(err) ??
          this._localize?.("ui.common.unknown_error") ??
          String(err);
        this._recompute();
      });
      this._subscriptions.push(subscription);
    }

    observeConditionChanges(
      conditions,
      () => (this._conditionHass ?? conditionHass).locale,
      () => (this._conditionHass ?? conditionHass).config,
      (unsub) => this._listeners.push(unsub),
      () => this._recompute()
    );

    this._recompute();
  }

  private _recompute(): void {
    if (!this._split || !this._conditionHass) {
      this._setResult("unknown", undefined);
      return;
    }

    const conditionHass = this._conditionHass;
    const context = this._getContext?.() ?? {};
    const clientEvaluator: ClientConditionEvaluator = (condition) => {
      try {
        return checkConditionsMet(
          [condition as Condition],
          conditionHass,
          context
        );
      } catch (_err) {
        return false;
      }
    };

    // A failed subtree stays unknown, so it only hides the card when the
    // result depends on it (a true `or` sibling still wins).
    const value = this._split.evaluate(clientEvaluator, this._serverResults);
    const error = firstDefined(this._subtreeErrors);
    if (value === undefined && error !== undefined) {
      this._setResult("hidden", error);
      return;
    }

    const result: ConditionEvaluation =
      value === undefined ? "unknown" : value ? "visible" : "hidden";

    this._setResult(result, error ?? firstDefined(this._subtreeTemplateErrors));
  }

  private _setResult(
    result: ConditionEvaluation,
    error: string | undefined
  ): void {
    this._result = result;
    this._error = error;
    if (result === this._notifiedResult && error === this._notifiedError) {
      return;
    }
    this._notifiedResult = result;
    this._notifiedError = error;
    this._onResult(result, error);
  }

  private _teardown(): void {
    this._generation += 1;
    if (this._resubscribeTimeout !== undefined) {
      clearTimeout(this._resubscribeTimeout);
      this._resubscribeTimeout = undefined;
    }
    for (const subscription of this._subscriptions) {
      subscription.then((unsub) => unsub()).catch(() => undefined);
    }
    this._subscriptions = [];
    for (const unsub of this._listeners) {
      unsub();
    }
    this._listeners = [];
    this._split = undefined;
    this._serverResults = {};
    this._subtreeErrors = {};
    this._subtreeTemplateErrors = {};
    this._subscribedSignature = undefined;
    this._pendingSignature = undefined;
    this._hasPendingResubscribe = false;
    this._subscribedConnection = undefined;
  }
}

const EMPTY_STATES: ConditionHass["states"] = new Map();

const readsKey = (reads: ConditionStateReads | undefined) =>
  reads && `${reads.location}|${reads.entityIds.join(",")}`;

/**
 * {@link ConditionEvaluator} for a Lit host. Reads states, user, config,
 * locale, registries and the connection from context; the host only passes
 * the tree to {@link observe}. Listens to state changes only for the
 * entities that client conditions read.
 */
export class ConditionEvaluatorController extends ContextController {
  @consumeContext({ context: entityStatesHubContext, subscribe: true })
  private _hub?: EntityStatesHub | null;

  @consumeContext({ context: configContext, subscribe: true })
  private _hassConfig?: HomeAssistantConfig | null;

  @consumeContext({ context: internationalizationContext, subscribe: true })
  private _i18n?: HomeAssistantInternationalization | null;

  @consumeContext({ context: registriesContext, subscribe: true })
  private _registries?: HomeAssistantRegistries | null;

  @consumeContext({
    context: connectionContext,
    subscribe: true,
    transform: (value) => value?.connection,
  })
  private _connection?: Connection;

  private readonly _evaluator: ConditionEvaluator;

  // Hosts without conditions skip the per-state-message input rebuild.
  private _observing = false;

  private _inputsStale = false;

  private _connected = false;

  private _stateReads?: ConditionStateReads;

  private _readsConditions?: VisibilityCondition[];

  private _readsEntityId?: string;

  private _subscribedHub?: EntityStatesHub;

  private _subscribedReads?: string;

  private _unsubHub?: UnsubscribeFunc;

  constructor(
    host: ReactiveControllerHost & HTMLElement,
    options: ConditionEvaluatorOptions
  ) {
    super(host);
    this._evaluator = new ConditionEvaluator({
      resubscribeDelay: options.resubscribeDelay,
      onResult: (result, error) => {
        options.onResult(result, error);
        host.requestUpdate();
      },
    });
  }

  public get result(): ConditionEvaluation {
    return this._evaluator.result;
  }

  public get error(): string | undefined {
    return this._evaluator.error;
  }

  public observe(
    conditions: VisibilityCondition[] | undefined,
    getContext?: () => ConditionContext
  ): void {
    this._observing = conditions !== undefined;
    const entityId = getContext?.().entity_id;
    if (
      conditions !== this._readsConditions ||
      entityId !== this._readsEntityId
    ) {
      this._readsConditions = conditions;
      this._readsEntityId = entityId;
      this._stateReads =
        conditions && extractConditionStateReads(conditions, entityId);
    }
    if (this._observing && this._inputsStale) {
      this._pushInputs();
    }
    this._evaluator.observe(conditions, getContext);
    this._syncHubSubscription();
  }

  public hostConnected(): void {
    this._connected = true;
    this._evaluator.connect();
    this._syncHubSubscription();
  }

  public hostDisconnected(): void {
    this._connected = false;
    this._syncHubSubscription();
    this._evaluator.disconnect();
  }

  protected contextUpdated(): void {
    this._syncHubSubscription();
    if (!this._observing) {
      this._inputsStale = true;
      return;
    }
    this._pushInputs();
  }

  private _syncHubSubscription(): void {
    const hub = (this._connected && this._hub) || undefined;
    const reads = hub && this._stateReads;
    const key = readsKey(reads);
    if (hub === this._subscribedHub && key === this._subscribedReads) {
      return;
    }
    this._unsubHub?.();
    this._unsubHub = undefined;
    this._subscribedHub = hub;
    this._subscribedReads = key;
    if (!hub || !reads) {
      return;
    }
    this._unsubHub = subscribeConditionStateReads(hub, reads, () =>
      this._pushInputs()
    );
  }

  private _pushInputs(): void {
    this._inputsStale = false;
    const hassConfig = this._hassConfig;
    const locale = this._i18n?.locale;
    // States and registries load after connect; missing ones read as empty,
    // so conditions that don't need them are not held back.
    this._evaluator.setInputs(
      hassConfig && locale
        ? {
            states: this._hub?.states ?? EMPTY_STATES,
            user: hassConfig.user,
            locale,
            config: hassConfig.config,
            entities: this._registries?.entities ?? {},
            devices: this._registries?.devices ?? {},
            areas: this._registries?.areas ?? {},
          }
        : undefined,
      this._connection,
      this._i18n?.localize
    );
  }
}
