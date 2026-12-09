export function referralHistoryCategory(name: string) {
  switch (name) {
    case "Academic Concern":
      return "academicConcerns";
    case "Behavioral Concern":
      return "behavioralConcerns";
    case "Positive Behavior Shout Out!":
      return "positiveShoutOuts";
    default:
      return "punishments";
  }
}
