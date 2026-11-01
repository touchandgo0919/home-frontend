(() => {
  const hostname = window.location.hostname;
  const apiBaseUrl = hostname.startsWith("home.")
    ? window.location.origin
    : "https://home-api.zhaoyouning.com";
  window.HOME_CONFIG = {
    API_BASE_URL: apiBaseUrl,
    GOOGLE_CLIENT_ID: "430474605275-elquverqmmjdufjo8s8t5siein6pdlkm.apps.googleusercontent.com",
  };
})();
