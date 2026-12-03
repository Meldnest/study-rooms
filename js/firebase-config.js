// Multi-user, invite-only study rooms (Firebase project "Meldnest Study Rooms", id help-desk-agent).
// Web keys identify the project; they are not secrets. Access is enforced by firestore.rules (invite list).
// Set back to `export default null;` to run as a single user with progress kept in each browser.
// If the FIREBASE_* repository variables are set, the pipeline's build overrides this file.
export default {
  firebase: {
    apiKey: "AIzaSyCXwApheJ4qnBLkJ-VnDk75bVBvTESOQdM",
    authDomain: "help-desk-agent.firebaseapp.com",
    projectId: "help-desk-agent",
    appId: "1:142214154004:web:619557c51cb7326f0b6401"
  }
};
