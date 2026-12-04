// Front-end settings
window.OASIS_CONFIG = {
  // Server address. Empty = same site (the Cloudflare Worker serves these pages).
  API_BASE: "",
  VIP_PRICE: 0.25,
  // Language shown first. Players can switch with the selector; their choice is remembered.
  DEFAULT_LANG: "en",
  // Web-only banner (outside Pi Browser). Empty = no ads. Set to the https banner address of the ad network you chose.
  WEB_AD_UNIT: "",
  // Car pictures in the Garage. Set to false to fall back to the drawn cars at once (e.g. if the pictures must be replaced).
  CAR_PHOTOS: true,
  // Switches for optional parts (a white-label client build sets what it wants). Missing = on.
  // The real game (Mainnet). Players who open the old App Studio app are sent here.
  MAINNET_URL: "https://jerryoasis9559.pinet.com",
  // Sister games (each one has its own Pi app, prizes and wallet; same Pi account). Empty = tile hidden.
  FORTRESS_URL: "https://jerryfortressqx7670.pinet.com",
  OCEAN_URL: "https://oceankingdomzx3175.pinet.com",
  FEATURES: { crypto: true, fireside: true },
};
