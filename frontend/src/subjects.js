const commonSubjects = [
  "Mathematics",
  "Basic Mathematics",
  "English",
  "Kiswahili",
  "Biology",
  "Chemistry",
  "Physics",
  "Geography",
  "History",
  "Civics",
  "Science",
  "Commerce",
  "Book Keeping",
  "Agriculture",
  "Computer Studies",
  "Information and Computer Studies",
  "Literature in English",
  "General Studies",
  "Bible Knowledge",
  "Islamic Knowledge",
];

export function getSubjectOptions(additionalSubjects = []) {
  const seen = new Set();
  const options = [];
  [...commonSubjects, ...additionalSubjects]
    .map((subject) => (typeof subject === "string" ? subject.trim() : ""))
    .filter(Boolean)
    .forEach((subject) => {
      const key = subject.toLocaleLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push(subject);
      }
    });
  return options;
}
