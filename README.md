# Book Club Manager

Readers join reading circles; hosts run them. A host creates a club with a member limit, assigns its current book and schedules meetings, and can ask a model for draft discussion questions that they edit and confirm before anything is saved.

`SPEC.md` is the specification and source of truth, `AGENTS.md` is what the agent reads every session.

## Commands

```bash
npm install
npm test            # all tests
npm run coverage    # tests with coverage gates (branches included)
node checks/ex2.mjs # the course's spec check
```

Copy `.env.example` to `.env` for local use. Real keys never go into git.
