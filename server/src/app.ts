import express, { Express, Request, Response } from 'express';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import cookieParser from 'cookie-parser';
import { openApiSpec } from './docs/openapi';
import { globalErrorHandler, notFoundHandler } from './middlewares/globalErrorHandler.middleware';
import './models';
import userRouter from './routes/user.route';
import productRouter from './routes/product.route';
import categoryRouter from './routes/category.route';
import shopRouter from './routes/shop.route';
import supplierRouter from './routes/supplier.route';
import inventoryRouter from './routes/inventory.route';
import authRouter from './routes/auth.route';
import purchaseOrderRouter from './routes/purchaseOrder.route';
import salesOrderRouter from './routes/salesOrder.route';
import dashboardRouter from './routes/dashboard.route';
import marketRouter from './routes/market.route';
import transferRouter from './routes/transfer.route';
import stockLedgerRouter from './routes/stockLedger.route';
import inviteRouter from './routes/invite.route';

dotenv.config();

const app: Express = express();
const allowedOrigins = [
  "http://localhost:5173",
  "https://invento-hub-mfhu.vercel.app",
  ...(process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean)
    : []),
];

// ---------- MIDDLEWARE ----------
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("CORS origin not allowed"));
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// ---------- RATE LIMITING ----------
// applies to auth routes to prevent brute-force login/reset attacks
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 20,                   // limit each IP to 20 requests per window
  message: { success: false, message: "Too many requests. Please try again after 15 minutes." },
  standardHeaders: true,     // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false,      // Disable the `X-RateLimit-*` headers
});

// App-wide rate limiting: Protects all routes against basic DoS attacks by restricting the number of requests per IP
// prevents DoS attacks
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minute window
  max: 5000,                 // Increased for dev mode
  message: { success: false, message: "Too many requests. Please try again after 15 minutes." },
  standardHeaders: true,
  legacyHeaders: false,
});

// ---------- LOGGING ----------
// Use morgan to log HTTP requests to the console.
// We generally only enable it in development mode so production logs remain uncluttered.
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
}

// Apply the global rate limiter BEFORE the routes
app.use(globalLimiter);

// ---------- ROUTES ----------
app.use('/api/auth', authLimiter, authRouter);    //auth routes
app.use('/api/users', userRouter);                //user routes
app.use('/api/products', productRouter);          //product routes
app.use('/api/categories', categoryRouter);       //category routes
app.use('/api/suppliers', supplierRouter);        //supplier routes
app.use('/api/shops', shopRouter);                //shop routes
app.use('/api/inventory', inventoryRouter);       //inventory routes
app.use('/api/purchase-orders', purchaseOrderRouter); //purchase order routes
app.use('/api/sales-orders', salesOrderRouter);   //sales order routes
app.use('/api/dashboard', dashboardRouter);       //dashboard routes
app.use('/api/market', marketRouter);             //market routes
app.use('/api/transfers', transferRouter);        //stock transfer routes
app.use('/api/stock-ledger', stockLedgerRouter);  //stock ledger analytics routes
app.use('/api/invites', inviteRouter);            //invite management routes

// ---------- API DOCS (SWAGGER UI) ----------
app.get('/api-docs.json', (req: Request, res: Response) => {
  res.status(200).json(openApiSpec);
});

app.use(
  '/api-docs',
  swaggerUi.serve,
  swaggerUi.setup(openApiSpec, {
    customSiteTitle: 'InventoHub API Docs',
    swaggerOptions: {
      persistAuthorization: true,
    },
  })
);

// ---------- HEALTH CHECK ----------
app.get('/api/health', (req: Request, res: Response) => {
  const dbState = mongoose.connection.readyState;
  const dbStatus = dbState === 1 ? "connected" : dbState === 2 ? "connecting" : "disconnected";

  res.status(200).json({
    status: "ok",
    db: dbStatus,
    uptime: `${Math.floor(process.uptime())}s`,
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (req: Request, res: Response) => {
  res.send('<h1>Welcome to InventoHub Server your one place to manage all inventory tasks!</h1>');
});

// ---------- ERROR HANDLING MIDDLEWARE ----------
app.use(notFoundHandler);
app.use(globalErrorHandler);

export default app;
