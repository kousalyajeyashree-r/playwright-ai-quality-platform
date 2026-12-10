import { z } from 'zod';

export const ProductSchema = z.object({
  id: z.string().regex(/^SKU-\d+$/),
  name: z.string().min(2),
  category: z.enum(['electronics', 'home', 'accessories']),
  price: z.number().positive(),
  stock: z.number().int().nonnegative(),
  rating: z.number().min(0).max(5),
  shippingEtaDays: z.number().int().positive(),
});

export const ProductListResponseSchema = z.object({
  items: z.array(ProductSchema),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  }),
});

export const OrderResponseSchema = z.object({
  orderId: z.string().regex(/^ORD-\d+$/),
  status: z.enum(['CONFIRMED', 'PENDING', 'CANCELLED']),
  customer: z.object({
    name: z.string().min(1),
    email: z.string().email(),
    city: z.string().min(1),
  }),
  items: z.array(
    z.object({
      sku: z.string(),
      name: z.string(),
      unitPrice: z.number().positive(),
      qty: z.number().int().positive(),
    }),
  ).min(1),
  subtotal: z.number().nonnegative(),
  discount: z.number().nonnegative(),
  shipping: z.number().nonnegative(),
  total: z.number().nonnegative(),
  createdAt: z.string().datetime(),
});

export const ApiErrorSchema = z.object({
  error: z.string().min(1),
  code: z.string().min(1),
});
