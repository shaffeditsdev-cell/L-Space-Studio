// Lets non-component code (actions, form callbacks) change the route, like the original go().
let navigate = null;
export const setNavigator = (fn) => { navigate = fn; };
export const go = (path) => { if (navigate) navigate(path); };
