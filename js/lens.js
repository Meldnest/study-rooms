// The exam lens (docs/LIFELONG-LEARNING.md). Lifelong rooms (examLens: "optional") lead with concepts: exam weights,
// emphasised topics, practice exams and exam-weighted readiness appear only for learners whose goals include passing
// the exam. Rooms without examLens keep the lens on, as before. Pure apart from the defaults, so it is unit-tested.
import { ROOM } from "./room.js";
import { Store } from "./store.js";

export const isLifelong = (room = ROOM) => room?.examLens === "optional";
// Goals a new plan starts with: master the concepts in lifelong rooms, pass the exam elsewhere.
export const defaultObjectives = (room = ROOM) => isLifelong(room) ? ["fundamentals"] : ["pass"];
export function examLensOn(room = ROOM, profile = Store.s.profile) {
  if (!isLifelong(room)) return true;
  return !!room?.exam && (profile?.objectives?.length ? profile.objectives : defaultObjectives(room)).includes("pass");
}
