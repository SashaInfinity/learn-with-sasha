/**
 * Express 4 does not catch rejected promises returned by route handlers: an
 * async handler that throws becomes an unhandledRejection, which in Node 20
 * terminates the process. A single bad DB credential therefore took the whole
 * server down on every authenticated request instead of returning a 500.
 *
 * `asyncRouter()` returns a Router whose handlers are wrapped so rejections go
 * to `next(err)` and land in the error middleware in index.ts.
 */
import { Router, type IRouter, type RequestHandler } from 'express';

function wrap(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete' | 'use';
const METHODS: Method[] = ['get', 'post', 'put', 'patch', 'delete', 'use'];

export function asyncRouter(): IRouter {
  const router = Router();
  for (const method of METHODS) {
    const original = router[method].bind(router) as (...args: unknown[]) => unknown;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (router as any)[method] = (...args: unknown[]) =>
      original(
        // Error middleware takes 4 args — leave it alone, Express identifies it
        // by arity. Everything else with a function body gets wrapped.
        ...args.map((arg) =>
          typeof arg === 'function' && arg.length < 4 ? wrap(arg as RequestHandler) : arg,
        ),
      );
  }
  return router;
}
