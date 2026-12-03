# Future enhancements

Done in v3: multiple rooms, invite-only multi-user with roles, team rooms, AI room generation with your own provider.


| Priority | Enhancement | Notes / trade-off |
|---|---|---|
| High | **Browser lab** link-outs per task (Killercoda scenarios) | Turns mock tasks into "open a cluster" buttons. |
| Medium | Web Push reminders for due reviews | Needs a push service; the free route is Firebase Cloud Messaging. |
| Medium | Real-voice audio | Re-record the 14 scripts (in `content/catalog.json` transcripts) with a human voice or a better TTS. |
| Medium | Command typing drills | Type the kubectl command from a prompt; graded by regex. Builds exam speed. |
| Medium | Cohorts per room | Optional opt-in leaderboard or shared streaks per room (needs a consent field and a summary doc, since progress is private). |
| Medium | Room-level access | Restrict a team room to some members (an `allowed` list on the room doc and a rules check). |
| Medium | AI audio for generated rooms | Generate narration scripts with the same LLM and record them with a TTS service into `rooms/<id>/audio`. |
| Medium | Partial regeneration | Regenerate one chapter or one paper in Room Studio instead of the whole room. |
| Low | Privacy-friendly analytics (Plausible/GoatCounter free tier) | Which items users abandon; tune plan estimates. |
| Low | Form-based editor | Edit cards and questions in forms instead of raw JSON. |
| Low | Email invitations | A Cloud Function (paid Blaze plan) or a mail service to send invites automatically. |
