
const expenseModel = require("../models/expense.model")

exports.createExpense = async (req, res) => {
  try {
    const { title, amount, category, paymentMethod, date, notes, user } = req.body;

    const expense = new expenseModel({
      title,
      amount,
      category,
      paymentMethod,
      date,
      notes,
      user
    });

    await expense.save();
    res.status(201).json(expense);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

exports.getExpenses = async (req, res) => {
  try {
    const { userId } = req.query; // optional filter by user
    const query = userId ? { user: userId } : {};

    const expenses = await expenseModel.find(query)
      .populate("category", "name") // fetch category name
      .populate("user", "name email"); // fetch user details (only needed fields)

    res.status(200).json(expenses);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};


exports.getExpenseById = async (req, res) => {
  try {
    const expense = await expenseModel.findById(req.params.id)
      .populate("category", "name") // fetch category name
      .populate("user", "name email"); // fetch user details (only needed fields)

    if (!expense) {
      return res.status(404).send();
    }
    res.status(200).send(expense);
  } catch (error) {
    res.status(400).send(error);
  }
};
    

exports.updateExpense = async (req, res) => {
  try {
    const expense = await expenseModel.findByIdAndUpdate(req.params.id, req.body, { new: true })
      .populate("category", "name") // fetch category name
      .populate("user", "name email"); // fetch user details (only needed fields)

    if (!expense) {
      return res.status(404).send();
    }
    res.status(200).send(expense);
  } catch (error) {
    res.status(400).send(error);
  }
};
    
exports.deleteExpense = async (req, res) => {
    try {
        const expense = await expenseModel.findByIdAndDelete(req.params.id)
        if (!expense) {
            return res.status(404).send()
        }
        res.status(200).send(expense)
    } catch (error) {
        res.status(400).send(error)
    }
}

exports.getTotalSpending = async (req, res) => {
  try {
    const { userId, categoryId, startDate, endDate } = req.query;

    // Build match query
    const match = {};
    if (userId) match.user = userId;
    if (categoryId) match.category = categoryId;
    if (startDate && endDate) {
      match.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
    }

    // Aggregation pipeline
    const totalSpending = await expenseModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: null, // group all matching docs
          totalAmount: { $sum: "$amount" },
          count: { $sum: 1 }, // optional: number of expenses
        },
      },
    ]);

    res.status(200).json({
      totalSpending: totalSpending[0]?.totalAmount || 0,
      expenseCount: totalSpending[0]?.count || 0,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};


exports.getTotalSpendingByCategory = async (req, res) => {
  try {
    const { userId, startDate, endDate } = req.query;

    const match = {};
    if (userId) match.user = userId;
    if (startDate && endDate) {
      match.date = { $gte: new Date(startDate), $lte: new Date(endDate) };
    }

    const spendingByCategory = await expenseModel.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$category", // group by category
          totalAmount: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
      {
        $lookup: {
          from: "categories", // collection name
          localField: "_id",
          foreignField: "_id",
          as: "category",
        },
      },
      { $unwind: "$category" },
      {
        $project: {
          _id: 0,
          categoryId: "$category._id",
          categoryName: "$category.name",
          totalAmount: 1,
          count: 1,
        },
      },
    ]);

    res.status(200).json(spendingByCategory);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
