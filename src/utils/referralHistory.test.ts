import { referralHistoryCategory } from "./referralHistory";

test.each([
  ["Academic Concern", "academicConcerns"],
  ["Behavioral Concern", "behavioralConcerns"],
  ["Positive Behavior Shout Out!", "positiveShoutOuts"],
  ["Dress Code", "punishments"],
])("groups %s in its own student history category", (name, category) => {
  expect(referralHistoryCategory(name)).toBe(category);
});
