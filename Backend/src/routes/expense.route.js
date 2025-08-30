const express = require("express");
const router = express.Router();
const expenseController = require("../controllers/expense.controller");
const isAuthenticated = require("../middlewares/auth.middleware");

// Existing routes
router.post("/expenses", expenseController.createExpense);
router.get("/expenses", expenseController.getExpenses);
router.get("/expenses/:id", expenseController.getExpenseById);
router.put("/expenses/:id", expenseController.updateExpense);
router.delete("/expenses/:id", expenseController.deleteExpense);

// New spending APIs
router.get("/analytics/total", expenseController.getTotalSpending);
router.get("/analytics/by-category", expenseController.getTotalSpendingByCategory);

module.exports = router;
