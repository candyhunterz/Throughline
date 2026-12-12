/**
 * Plain constants shared by server and client components. They live outside any
 * "use client" module because a server component that imports a value from one gets a
 * client reference, not the value.
 */
export const DISMISS_OUTCOME_LABEL = "Dismiss";
export const DISMISS_OUTCOME_HINT = "Didn't happen, or not worth keeping.";
/** How many items a thread page shows per section before pointing to the full list. */
export const THREAD_SECTION_LIMIT = 50;
