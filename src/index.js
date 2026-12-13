import PostalMime from 'postal-mime';
import { fetchHandler, receiveEmail, cleanup } from './core.js';
export default {
  fetch: fetchHandler,
  async email(message, env) { await receiveEmail(message, env, raw => PostalMime.parse(raw)); },
  async scheduled(controller,env) { await cleanup(env); }
};
