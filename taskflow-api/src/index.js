import { handleApi } from './d1-api.js';

export default {
  fetch(request, env) {
    return handleApi(request, env);
  },
};
