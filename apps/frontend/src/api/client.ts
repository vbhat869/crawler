import axios, { type AxiosError, type AxiosRequestConfig } from 'axios';
import type { ApiErrorShape } from '../types/api';

/** Axios error augmented with our standardised envelope's code. */
export interface ApiError extends AxiosError<{ error?: ApiErrorShape }> {
  code?: string;
}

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
  (error: ApiError) => {
    const apiError = error.response?.data?.error;
    if (apiError) {
      error.message = apiError.message || error.message;
      error.code = apiError.code;
    }
    return Promise.reject(error);
  },
);

/** Helper to unwrap `res.data`. */
export const get = <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
  api.get<T>(url, config).then((r) => r.data);

export const post = <T>(
  url: string,
  body?: unknown,
  config?: AxiosRequestConfig,
): Promise<T> => api.post<T>(url, body, config).then((r) => r.data);
