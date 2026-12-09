-- The sign-up helper runs only as a trigger; nobody should be able to call it directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
