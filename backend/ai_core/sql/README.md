# Requested reasoning effort metadata

Before deploying the code that writes `requested_reasoning_effort`, apply
`add_requested_reasoning_effort.sql` once to each database. The repository
currently ignores `ai_core` migrations, so Django will not apply this schema
change automatically. Do not apply it again if the column already exists.

The column is nullable: existing calls remain `NULL` and are not backfilled.
New calls also record `NULL` if no request is prepared or if the prompt model
does not yet have a `reasoning_effort` field. Once per-prompt reasoning support
is available, an empty string means the model default was selected; other
values record the effort selected when preparing the request. A recorded value
does not establish that the request reached the provider or was honored.

The field does not change the OpenRouter request. To compare durations by
effort, deploy it alongside or after the separate per-prompt reasoning feature.
