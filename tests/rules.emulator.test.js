// Firestore security rules, run against Google's official emulator (needs Java 11+):
//   npm install && npm run test:rules
import test, { before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, where } from "firebase/firestore";

let env;
const as = (uid, email) => env.authenticatedContext(uid, { email, email_verified: true }).firestore();
before(async () => { env = await initializeTestEnvironment({ projectId: "demo-study-rooms", firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") } }); });
after(async () => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, "members/admin@x.com"), { role: "admin" });
    await setDoc(doc(db, "members/member@x.com"), { role: "member" });
    await setDoc(doc(db, "rooms/pub"), { pack: "{}", title: "P", published: true });
    await setDoc(doc(db, "rooms/draft"), { pack: "{}", title: "D", published: false });
    await setDoc(doc(db, "users/m1/progress/cka"), { state: "{}" });
  });
});
const admin = () => as("a1", "admin@x.com"), member = () => as("m1", "member@x.com"), stranger = () => as("s1", "stranger@x.com");

test("strangers (signed in, not invited) can read nothing", async () => {
  await assertFails(getDoc(doc(stranger(), "rooms/pub")));
  await assertFails(getDoc(doc(stranger(), "members/admin@x.com")));
  await assertSucceeds(getDoc(doc(stranger(), "members/stranger@x.com")));  // may check its own invite (absent)
  await assertFails(setDoc(doc(stranger(), "users/s1/progress/cka"), { state: "{}" }));
});
test("members: own invite, own progress, published rooms only", async () => {
  await assertSucceeds(getDoc(doc(member(), "members/member@x.com")));
  await assertFails(getDocs(collection(member(), "members")));
  await assertSucceeds(setDoc(doc(member(), "users/m1/progress/cka"), { state: "{}" }));
  await assertFails(getDoc(doc(member(), "users/a1/progress/cka")));
  await assertFails(setDoc(doc(member(), "users/a1/progress/cka"), { state: "{}" }));
  await assertSucceeds(getDocs(query(collection(member(), "rooms"), where("published", "==", true))));
  await assertFails(getDocs(collection(member(), "rooms")));
  await assertFails(getDoc(doc(member(), "rooms/draft")));
  await assertFails(setDoc(doc(member(), "rooms/new"), { pack: "{}", title: "x", published: true }));
  await assertFails(setDoc(doc(member(), "members/friend@x.com"), { role: "member" }));
});
test("admins: manage members and rooms, can't lock themselves out", async () => {
  await assertSucceeds(getDocs(collection(admin(), "members")));
  await assertSucceeds(setDoc(doc(admin(), "members/new@x.com"), { role: "member" }));
  await assertFails(setDoc(doc(admin(), "members/New@x.com"), { role: "member" }));      // emails stored lower-case
  await assertFails(setDoc(doc(admin(), "members/x@x.com"), { role: "owner" }));         // only admin|member
  await assertFails(setDoc(doc(admin(), "members/admin@x.com"), { role: "member" }));    // no self-demotion
  await assertFails(deleteDoc(doc(admin(), "members/admin@x.com")));                     // no self-removal
  await assertSucceeds(getDocs(collection(admin(), "rooms")));
  await assertSucceeds(setDoc(doc(admin(), "rooms/new"), { pack: "{}", title: "x", published: false }));
  await assertSucceeds(deleteDoc(doc(admin(), "rooms/draft")));
  await assertFails(getDoc(doc(admin(), "users/m1/progress/cka")));                      // progress is private, even from admins
});
