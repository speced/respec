// A spec file whose imports fail to load registers no specs and raises no
// error, so a missing static-server mount leaves the suite green with fewer
// specs. A script's error event does not bubble to window, so listen in the
// capture phase and throw where Jasmine reports uncaught errors.
function failOnScriptLoadError(event) {
  const { target } = event;
  if (target instanceof HTMLScriptElement) {
    throw new Error(`Failed to load ${target.src}`);
  }
}

window.addEventListener("error", failOnScriptLoadError, true);

// Specs that add a broken script on purpose must not trip the listener.
jasmine.getEnv().addReporter({
  jasmineStarted() {
    window.removeEventListener("error", failOnScriptLoadError, true);
  },
});
