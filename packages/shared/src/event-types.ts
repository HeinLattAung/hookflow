/** For example order.created */
export const EVENT_TYPE_PATTERN = /^[A-Za-z0-9]+([._-][A-Za-z0-9]+)*$/;
export const EVENT_TYPE_MAX_LENGTH = 255;

/** In an endpoint's subscriptions, matches every event type. */
export const ALL_EVENTS = '*';
