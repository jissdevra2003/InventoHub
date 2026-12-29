import express from "express";
import { authMiddleware } from "../middlewares/auth.middleware";
import { rbac } from "../middlewares/rbac.middleware";
import { PERMISSIONS } from "../permissions/main.perm";
import {
  createCategory,
  listCategories,
  updateCategory,
  deleteCategory,
} from "../controllers/category.controller";

const categoryRouter = express.Router();

categoryRouter.use(authMiddleware);

categoryRouter.post("/", rbac([PERMISSIONS.PRODUCT.CREATE]), createCategory);
categoryRouter.get("/", rbac([PERMISSIONS.PRODUCT.READ]), listCategories);
categoryRouter.patch("/:categoryId", rbac([PERMISSIONS.PRODUCT.UPDATE]), updateCategory);
categoryRouter.delete("/:categoryId", rbac([PERMISSIONS.PRODUCT.DELETE]), deleteCategory);

export default categoryRouter;
