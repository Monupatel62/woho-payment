export const purchasableSubjects = [
  "Engineering Mathematics",
  "Discrete Mathematics",
  "Digital Logic",
  "Programming",
  "Data Structures",
  "Algorithms",
  "Computer Organization",
  "Theory of Computation",
  "Compiler Design",
  "Operating System",
  "DBMS",
  "Computer Networks",
  "General Aptitude",
] as const;

export type PurchasableSubject = typeof purchasableSubjects[number];
