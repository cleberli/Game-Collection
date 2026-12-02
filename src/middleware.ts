import { defineMiddleware } from 'astro:middleware';
import { currentUser } from './lib/auth';

export const onRequest = defineMiddleware((context, next) => {
  context.locals.user = currentUser(context.cookies);
  return next();
});
