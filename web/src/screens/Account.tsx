/** Account screen: the sign-in/register form for guests, or the account page once signed in. */

import { user } from '../lib/store.ts';
import { AuthForm } from './account/AuthForm.tsx';
import { SignedIn } from './account/SignedIn.tsx';

export function Account() {
  return user.value ? <SignedIn /> : <AuthForm />;
}
