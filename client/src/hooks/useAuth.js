// Give guarded pages access to the current user and session actions.
import { createContext, useContext } from 'react';
export const AuthContext = createContext(null);
// Read the provider shared by navigation, forms and socket hooks.
export function useAuth() {
  return useContext(AuthContext);
}
