const express = require("express");
const router = express.Router();
const categorycontroller = require("../controllers/category.controller")
const isAuthenticated = require("../middlewares/auth.middleware");

router.get("/categories", isAuthenticated, categorycontroller.getCategories);
router.post("/categories", isAuthenticated, categorycontroller.createCategory);
router.put("/categories/:id", isAuthenticated, categorycontroller.updateCategory);
router.delete("/categories/:id", isAuthenticated, categorycontroller.deleteCategory);

module.exports = router;