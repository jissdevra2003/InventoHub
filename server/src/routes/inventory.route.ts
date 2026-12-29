import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { rbac } from "../middlewares/rbac.middleware";
import { PERMISSIONS } from "../permissions/main.perm";
import {
    listInventoryByShop,
    increaseInventory,
    decreaseInventory,
    listLowStockInventory
} from "../controllers/inventory.controller";

const inventoryRouter = express.Router();

inventoryRouter.use(authMiddleware);

inventoryRouter.get("/shops/:shopId/inventory", rbac([PERMISSIONS.INVENTORY.VIEW]), listInventoryByShop);
inventoryRouter.patch("/increase", rbac([PERMISSIONS.INVENTORY.ADJUST]), increaseInventory);
inventoryRouter.patch("/decrease", rbac([PERMISSIONS.INVENTORY.ADJUST]), decreaseInventory);
inventoryRouter.get("/low-stock", rbac([PERMISSIONS.INVENTORY.VIEW]), listLowStockInventory);

export default inventoryRouter;
