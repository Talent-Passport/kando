-- Apply before deploying the code that writes this field. Existing rows remain
-- NULL because their requested reasoning effort was not captured at call time.
ALTER TABLE promptcallmetadata
ADD COLUMN requested_reasoning_effort varchar(10) NULL;
