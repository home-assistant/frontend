// Input types whose fields block implicit submission, from the HTML spec
const BLOCKING_TYPES = new Set([
  "text",
  "search",
  "tel",
  "url",
  "email",
  "password",
  "date",
  "month",
  "week",
  "time",
  "datetime-local",
  "number",
]);

// Form-associated fields with an input type, like hac-input, count like the
// native input they stand for
const blocksImplicitSubmission = (el: Element): boolean => {
  const type = (el as Partial<HTMLInputElement>).type;
  return (
    typeof type === "string" &&
    BLOCKING_TYPES.has(type) &&
    (el instanceof HTMLInputElement || el.localName.includes("-"))
  );
};

/**
 * Submits the form like pressing Enter in a native input does: clicks the
 * first submit button, also an image button or a custom element like
 * `wa-button`, so its name and value are sent. A disabled one does nothing. Without a submit
 * button, only a form with a single text field is submitted.
 * `requestSubmit()` is from Chrome 76 and Safari 16.
 */
export const submitImplicitly = (form: HTMLFormElement): void => {
  const elements = Array.from(form.elements) as HTMLElement[];
  // form.elements leaves out image buttons, for historical reasons
  const imageButtons = Array.from(
    (form.getRootNode() as ParentNode).querySelectorAll<HTMLInputElement>(
      'input[type="image"]'
    )
  ).filter((el) => el.form === form);
  const submitter = [
    ...elements.filter(
      (el) => (el as Partial<HTMLButtonElement>).type === "submit"
    ),
    ...imageButtons,
  ].sort((a, b) =>
    // eslint-disable-next-line no-bitwise
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  )[0];
  if (submitter) {
    if (!submitter.matches(":disabled")) {
      submitter.click();
    }
    return;
  }
  if (
    elements.filter(blocksImplicitSubmission).length === 1 &&
    "requestSubmit" in form
  ) {
    form.requestSubmit();
  }
};
