// https://gist.github.com/hagemann/382adfc57adbd5af078dc93feef01fe1
const SPECIAL_CHARACTERS =
  "àáâäæãåāăąабçćčđďдèéêëēėęěеёэфğǵгґḧîïíīįìıİиіїйкłлḿмñńǹňнôöòóœøōõőоṕпŕřрßśšşșсťțтûüùúūǘůűųувẃẍÿýыžźżз·";
// The last special character is replaced with the delimiter
const REPLACEMENT_CHARACTERS =
  "aaaaaaaaaaabcccdddeeeeeeeeeeefgggghiiiiiiiiiiijkllmmnnnnnoooooooooopprrrsssssstttuuuuuuuuuuvwxyyyzzzz";
// Built once: compiling it for every call took most of the time of a call
const SPECIAL_CHARACTERS_REGEX = new RegExp(
  SPECIAL_CHARACTERS.split("").join("|"),
  "g"
);
const COMPLEX_CYRILLIC = {
  ж: "zh",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ю: "iu",
  я: "ia",
  є: "ie",
};

export const slugify = (value: string, delimiter = "_") => {
  const replacements = `${REPLACEMENT_CHARACTERS}${delimiter}`;

  let slugified;

  if (value === "") {
    slugified = "";
  } else {
    slugified = value
      .toString()
      .toLowerCase()
      .replace(SPECIAL_CHARACTERS_REGEX, (c) =>
        replacements.charAt(SPECIAL_CHARACTERS.indexOf(c))
      ) // Replace special characters
      .replace(/[а-яє]/g, (c) => COMPLEX_CYRILLIC[c] || "") // Replace some cyrillic characters
      .replace(/(\d),(?=\d)/g, "$1") // Remove Commas between numbers
      .replace(/[^a-z0-9]+/g, delimiter) // Replace all non-word characters
      .replace(new RegExp(`(${delimiter})\\1+`, "g"), "$1") // Replace multiple delimiters with single delimiter
      .replace(new RegExp(`^${delimiter}+`), "") // Trim delimiter from start of text
      .replace(new RegExp(`${delimiter}+$`), ""); // Trim delimiter from end of text

    if (slugified === "") {
      slugified = "unknown";
    }
  }

  return slugified;
};
