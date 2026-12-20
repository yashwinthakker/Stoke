-- New tables here aren't granted to any role automatically, so the back office (service
-- role) needs this to keep and look up Siri keys. People still can't read or write keys:
-- RLS stays on with no policies, and nothing is granted to anon or authenticated.
grant select, insert, update, delete on public.siri_keys to service_role;
