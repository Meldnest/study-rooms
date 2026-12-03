// Multi-user, invite-only study rooms. Leave as null to run as a single user with progress in this browser.
// To turn it on, follow docs/MULTI-USER.md, then replace `null` with your Firebase web app settings, e.g.:
//
// export default {
//   firebase: {
//     apiKey: "AIza…",                               // web keys identify the project; they are not secrets.
//     authDomain: "study-rooms-xxxx.firebaseapp.com",  // Access is enforced by firestore.rules (invite list).
//     projectId: "study-rooms-xxxx",
//     appId: "1:123456789:web:abc123"
//   }
// };
export default null;
