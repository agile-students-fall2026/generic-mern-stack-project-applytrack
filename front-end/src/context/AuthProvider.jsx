import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContext'
import { api } from '../api'

/**
 * Keeps track of whether someone is logged in and provides log in / sign up / log out.
 *
 * The api remembers the session on this device, so a reload keeps you logged in.
 * Each function throws an Error with a user-friendly message if it fails
 * (e.g. "Incorrect password"), so pages can show it.
 *
 * After logOut() or deleteAccount() you don't need to navigate anywhere yourself: the route
 * guard in App.jsx sees `justLoggedOut` and takes the user to the Welcome screen.
 *
 * After logOutAllDevices(), or when the server stops accepting this device's token, the route guard
 * takes the user to Log In, which shows `loginNotice` to explain why (#235).
 */
export function AuthProvider({ children }) {
  const [isLoggedIn, setIsLoggedIn] = useState(() => api.hasSession())
  const [justLoggedOut, setJustLoggedOut] = useState(false)
  const [loginNotice, setLoginNotice] = useState('')

  // The server refused our token (e.g. "Log out of all devices" on another device): ask to log in again
  useEffect(
    () =>
      api.onSessionEnded(() => {
        setLoginNotice((current) => current || 'Your session has ended. Log in again to continue.')
        setJustLoggedOut(false)
        setIsLoggedIn(false)
      }),
    [],
  )

  const logIn = useCallback(async (credentials) => {
    const user = await api.logIn(credentials)
    setLoginNotice('')
    setJustLoggedOut(false)
    setIsLoggedIn(true)
    return user
  }, [])

  const signUp = useCallback(async (details) => {
    const user = await api.signUp(details)
    setLoginNotice('')
    setJustLoggedOut(false)
    setIsLoggedIn(true)
    return user
  }, [])

  const logOut = useCallback(async () => {
    await api.logOut()
    setJustLoggedOut(true)
    setIsLoggedIn(false)
  }, [])

  const logOutAllDevices = useCallback(async () => {
    await api.logOutAllDevices()
    setLoginNotice('You logged out of all devices. Log in again to continue.')
    setJustLoggedOut(false)
    setIsLoggedIn(false)
  }, [])

  const deleteAccount = useCallback(async () => {
    await api.deleteAccount()
    setJustLoggedOut(true)
    setIsLoggedIn(false)
  }, [])

  const value = useMemo(
    () => ({ isLoggedIn, justLoggedOut, loginNotice, logIn, signUp, logOut, logOutAllDevices, deleteAccount }),
    [isLoggedIn, justLoggedOut, loginNotice, logIn, signUp, logOut, logOutAllDevices, deleteAccount],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
