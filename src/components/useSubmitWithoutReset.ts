"use client";

import { startTransition } from "react";

/**
 * React 19 resets a <form action={…}> after every submit, even when the server action
 * returns a validation error, so the user would lose what they typed. Submitting through
 * this handler instead keeps the inputs as they are; `pending` from useActionState still works.
 *
 *   const [state, action, pending] = useActionState(serverAction, {});
 *   const onSubmit = useSubmitWithoutReset(action);
 *   <form onSubmit={onSubmit}>
 */
export function useSubmitWithoutReset(dispatch: (form: FormData) => void) {
  return (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => dispatch(data));
  };
}
