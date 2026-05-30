import axios from 'axios';

/**
 * Axios instance pointed at the relative `/api` path. In dev, Vite proxies this
 * to the Fastify backend; in production it would hit the same origin.
 */
export const api = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

// Surface the standardised error envelope's message where available.
api.interceptors.response.use(
  (res) => res,
  (error) => {
    const apiError = error.response?.data?.error;
    if (apiError) {
      error.message = apiError.message || error.message;
      error.code = apiError.code;
    }
    return Promise.reject(error);
  },
);

/** Helper to unwrap `res.data`. */
export const get = (url, config) => api.get(url, config).then((r) => r.data);
export const post = (url, body, config) => api.post(url, body, config).then((r) => r.data);
