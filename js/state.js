// The data every page shares. It sits in one box (an object) so any file
// can swap in a new list, e.g. state.brews = [...], which plain imports can't do.
export const state = {
  user: null,
  brews: [],
  gear: [],  // your equipment from Coffee Setup
  beans: [], // your beans from My Beans
};

window.state = state; // lets you look at your data in the browser console: type state.brews
