import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const app = express();
const PORT = process.env.PORT || 3000;

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_KEY,
    {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    }
);

app.use(cors());
app.use(express.json());

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 2 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'image/jpeg',
            'image/png',
            'application/pdf'
        ];

        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('Only JPG, PNG and PDF files are allowed.'));
        }
    }
});

// AUTHENTICATION MIDDLEWARE

const verifyUser = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                message: 'Access denied. Please log in.'
            });
        }

        const token = authHeader.split(' ')[1];

        const { data, error } = await supabase.auth.getUser(token);

        if (error || !data.user) {
            return res.status(401).json({
                message: 'Invalid or expired token.'
            });
        }

        req.user = data.user;

        req.db = createClient(
            process.env.SUPABASE_URL,
            process.env.SUPABASE_KEY,
            {
                global: {
                    headers: {
                        Authorization: 'Bearer ' + token
                    }
                },
                auth: {
                    persistSession: false,
                    autoRefreshToken: false
                }
            }
        );

        next();

    } catch (error) {
        res.status(401).json({
            message: 'Authentication failed.'
        });
    }
};

// AUTH ROUTES

app.post('/api/auth/signup', async (req, res) => {
    try {
        const { firstname, lastname, email, password } = req.body;

        if (!firstname || !lastname || !email || !password) {
            return res.status(400).json({
                message: 'All fields are required.'
            });
        }

        if (password.length < 6) {
            return res.status(400).json({
                message: 'Password must contain at least 6 characters.'
            });
        }

        const { data, error } = await supabase.auth.signUp({
            email,
            password,
            options: {
                data: {
                    firstname,
                    lastname
                }
            }
        });

        if (error) {
            return res.status(400).json({
                message: error.message
            });
        }

        res.status(201).json({
            message: 'Account created successfully.',
            user: data.user,
            session: data.session
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: 'Email and password are required.'
            });
        }

        const { data, error } =
            await supabase.auth.signInWithPassword({
                email,
                password
            });

        if (error) {
            return res.status(401).json({
                message: error.message
            });
        }

        res.json({
            message: 'Login successful.',
            user: data.user,
            session: data.session
        });

    } catch (error) {
        res.status(500).json({
            message: error.message
        });
    }
});

app.post('/api/auth/logout', verifyUser, async (req, res) => {
    res.json({
        message: 'Logged out successfully.'
    });
});

app.get('/api/auth/me', verifyUser, (req, res) => {
    res.json({
        user: req.user
    });
});

// CATEGORY ROUTES

app.get('/api/categories', verifyUser, async (req, res) => {
    try {
        let query = req.db
            .from('categories')
            .select('*')
            .eq('user_id', req.user.id)
            .order('name');

        if (req.query.type) {
            query = query.eq('type', req.query.type);
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json(data);

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

app.post('/api/categories', verifyUser, async (req, res) => {
    try {
        const { name, type } = req.body;
        const cleanName = typeof name === 'string' ? name.trim() : '';

        if (!cleanName || !type) {
            return res.status(400).json({
                message: 'Category name and type are required.'
            });
        }

        if (cleanName.length > 40) {
            return res.status(400).json({
                message: 'Category name must not exceed 40 characters.'
            });
        }

        if (!['income', 'expense'].includes(type)) {
            return res.status(400).json({
                message: 'Invalid category type.'
            });
        }

        const { data: existingCategory, error: duplicateError } = await req.db
            .from('categories')
            .select('id')
            .eq('user_id', req.user.id)
            .eq('type', type)
            .ilike('name', cleanName)
            .maybeSingle();

        if (duplicateError) throw duplicateError;

        if (existingCategory) {
            return res.status(409).json({
                message: 'You already have a category with this name and type.'
            });
        }

        const { data, error } = await req.db
            .from('categories')
            .insert({
                user_id: req.user.id,
                name: cleanName,
                type
            })
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            message: 'Category created successfully.',
            category: data
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

app.patch('/api/categories/:id', verifyUser, async (req, res) => {
    try {
        const { name } = req.body;
        const cleanName = typeof name === 'string' ? name.trim() : '';

        if (!cleanName) {
            return res.status(400).json({
                message: 'Category name is required.'
            });
        }

        if (cleanName.length > 40) {
            return res.status(400).json({
                message: 'Category name must not exceed 40 characters.'
            });
        }

        const { data: currentCategory, error: currentError } = await req.db
            .from('categories')
            .select('id, type')
            .eq('id', req.params.id)
            .eq('user_id', req.user.id)
            .maybeSingle();

        if (currentError) throw currentError;

        if (!currentCategory) {
            return res.status(404).json({
                message: 'Category not found.'
            });
        }

        const { data: duplicateCategory, error: duplicateError } = await req.db
            .from('categories')
            .select('id')
            .eq('user_id', req.user.id)
            .eq('type', currentCategory.type)
            .ilike('name', cleanName)
            .neq('id', req.params.id)
            .maybeSingle();

        if (duplicateError) throw duplicateError;

        if (duplicateCategory) {
            return res.status(409).json({
                message: 'Another category already has this name and type.'
            });
        }

        const { data, error } = await req.db
            .from('categories')
            .update({
                name: cleanName
            })
            .eq('id', req.params.id)
            .eq('user_id', req.user.id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            message: 'Category updated successfully.',
            category: data
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

app.delete('/api/categories/:id', verifyUser, async (req, res) => {
    try {
        const { count, error: countError } = await req.db
            .from('transaction')
            .select('id', { count: 'exact', head: true })
            .eq('category_id', req.params.id)
            .eq('user_id', req.user.id);

        if (countError) throw countError;

        if (count > 0) {
            return res.status(400).json({
                message: 'This category cannot be deleted because transactions are using it.'
            });
        }

        const { error } = await req.db
            .from('categories')
            .delete()
            .eq('id', req.params.id)
            .eq('user_id', req.user.id);

        if (error) throw error;

        res.json({
            message: 'Category deleted successfully.'
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// TRANSACTION VALIDATION

const validateTransaction = (body) => {
    const {
        type,
        category_id,
        amount,
        transaction_date,
        description
    } = body;

    if (!type || !category_id || !amount || !transaction_date) {
        return 'Type, category, amount and date are required.';
    }

    if (!['income', 'expense'].includes(type)) {
        return 'Transaction type must be income or expense.';
    }

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
        return 'Amount must be a number greater than zero.';
    }

    if (Number(amount) > 999999999999) {
        return 'Amount is too large.';
    }

    const date = new Date(transaction_date);

    if (Number.isNaN(date.getTime())) {
        return 'Enter a valid transaction date.';
    }

    if (transaction_date > new Date().toISOString().split('T')[0]) {
        return 'Future dates are not allowed.';
    }

    if (description && description.length > 100) {
        return 'Description must not exceed 100 characters.';
    }

    return null;
};

const checkCategory = async (req, categoryId, type) => {
    const { data, error } = await req.db
        .from('categories')
        .select('id')
        .eq('id', categoryId)
        .eq('user_id', req.user.id)
        .eq('type', type)
        .maybeSingle();

    if (error) throw error;

    return data;
};

// RECEIPT FUNCTIONS

const uploadReceipt = async (req, file) => {
    if (!file) return null;

    const extension = file.originalname.split('.').pop().toLowerCase();
    const filename = randomUUID() + '.' + extension;
    const filePath = req.user.id + '/' + filename;

    const { error } = await req.db.storage
        .from('receipts')
        .upload(filePath, file.buffer, {
            contentType: file.mimetype,
            upsert: false
        });

    if (error) throw error;

    return filePath;
};

const deleteReceipt = async (req, filePath) => {
    if (!filePath) return;

    const { error } = await req.db.storage
        .from('receipts')
        .remove([filePath]);

    if (error) {
        console.error('Receipt deletion error:', error.message);
    }
};

// TRANSACTION ROUTES

app.post(
    '/api/transactions',
    verifyUser,
    upload.single('receipt'),
    async (req, res) => {
        let receiptPath = null;

        try {
            const validationError = validateTransaction(req.body);

            if (validationError) {
                return res.status(400).json({
                    message: validationError
                });
            }

            const category = await checkCategory(
                req,
                req.body.category_id,
                req.body.type
            );

            if (!category) {
                return res.status(400).json({
                    message: 'Invalid category for this transaction type.'
                });
            }

            if (req.file) {
                receiptPath = await uploadReceipt(req, req.file);
            }

            const { data, error } = await req.db
                .from('transaction')
                .insert({
                    user_id: req.user.id,
                    category_id: req.body.category_id,
                    type: req.body.type,
                    amount: Number(req.body.amount),
                    transaction_date: req.body.transaction_date,
                    description: req.body.description?.trim() || null,
                    receipt_url: receiptPath
                })
                .select('*, categories(name)')
                .single();

            if (error) throw error;

            res.status(201).json({
                message: 'Transaction added successfully.',
                transaction: data
            });

        } catch (error) {
            if (receiptPath) {
                await deleteReceipt(req, receiptPath);
            }

            res.status(400).json({
                message: error.message
            });
        }
    }
);

// GET ALL TRANSACTIONS WITH FILTERS

app.get('/api/transactions', verifyUser, async (req, res) => {
    try {
        let query = req.db
            .from('transaction')
            .select('*, categories(name)')
            .eq('user_id', req.user.id)
            .order('transaction_date', { ascending: false });

        if (req.query.month) {
            const month = req.query.month;

            if (!/^\d{4}-\d{2}$/.test(month)) {
                return res.status(400).json({
                    message: 'Invalid month format. Use YYYY-MM.'
                });
            }

            const [year, monthNumber] = month.split('-').map(Number);

            if (monthNumber < 1 || monthNumber > 12) {
                return res.status(400).json({
                    message: 'Invalid month.'
                });
            }

            const startDate = month + '-01';

            const nextMonth = new Date(year, monthNumber, 1);
            const endDate = nextMonth.toISOString().split('T')[0];

            query = query
                .gte('transaction_date', startDate)
                .lt('transaction_date', endDate);
        }

        if (req.query.category) {
            query = query.eq('category_id', req.query.category);
        }

        if (req.query.type) {
            if (!['income', 'expense'].includes(req.query.type)) {
                return res.status(400).json({
                    message: 'Invalid transaction type.'
                });
            }

            query = query.eq('type', req.query.type);
        }

        if (req.query.search) {
            const search = req.query.search
                .replace(/[%_]/g, '');

            query = query.ilike('description', '%' + search + '%');
        }

        const { data, error } = await query;

        if (error) throw error;

        res.json(data);

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// MONTHLY DASHBOARD SUMMARY

app.get('/api/transactions/summary', verifyUser, async (req, res) => {
    try {
        const now = new Date();

        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');

        const startDate = year + '-' + month + '-01';

        const nextMonth = new Date(year, now.getMonth() + 1, 1);
        const endDate = nextMonth.toISOString().split('T')[0];

        const { data, error } = await req.db
            .from('transaction')
            .select('amount, type, categories(name)')
            .eq('user_id', req.user.id)
            .gte('transaction_date', startDate)
            .lt('transaction_date', endDate);

        if (error) throw error;

        let totalIncome = 0;
        let totalExpenses = 0;
        let expenseCount = 0;
        const categoryTotals = {};

        data.forEach((item) => {
            const amount = Number(item.amount);

            if (item.type === 'income') {
                totalIncome += amount;
            }

            if (item.type === 'expense') {
                totalExpenses += amount;
                expenseCount++;

                const categoryName =
                    item.categories?.name || 'Unknown';

                categoryTotals[categoryName] =
                    (categoryTotals[categoryName] || 0) + amount;
            }
        });

        let biggestCategory = null;
        let biggestAmount = 0;

        for (const name in categoryTotals) {
            if (categoryTotals[name] > biggestAmount) {
                biggestAmount = categoryTotals[name];
                biggestCategory = name;
            }
        }

        res.json({
            totalIncome,
            totalExpenses,
            balance: totalIncome - totalExpenses,
            transactionCount: data.length,
            expenseCount,
            biggestCategory,
            biggestCategoryAmount: biggestAmount
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// GET ONE TRANSACTION

app.get('/api/transactions/:id', verifyUser, async (req, res) => {
    try {
        const { data, error } = await req.db
            .from('transaction')
            .select('*, categories(name)')
            .eq('id', req.params.id)
            .eq('user_id', req.user.id)
            .single();

        if (error) throw error;

        res.json(data);

    } catch (error) {
        res.status(404).json({
            message: 'Transaction not found.'
        });
    }
});

// UPDATE TRANSACTION

app.patch(
    '/api/transactions/:id',
    verifyUser,
    upload.single('receipt'),
    async (req, res) => {
        let newReceiptPath = null;

        try {
            const validationError = validateTransaction(req.body);

            if (validationError) {
                return res.status(400).json({
                    message: validationError
                });
            }

            const { data: existing, error: fetchError } = await req.db
                .from('transaction')
                .select('*')
                .eq('id', req.params.id)
                .eq('user_id', req.user.id)
                .single();

            if (fetchError) throw fetchError;

            const category = await checkCategory(
                req,
                req.body.category_id,
                req.body.type
            );

            if (!category) {
                return res.status(400).json({
                    message: 'Invalid category for this transaction type.'
                });
            }

            let receiptPath = existing.receipt_url;

            if (req.body.remove_receipt === 'true') {
                receiptPath = null;
            }

            if (req.file) {
                newReceiptPath = await uploadReceipt(req, req.file);
                receiptPath = newReceiptPath;
            }

            const { data, error } = await req.db
                .from('transaction')
                .update({
                    category_id: req.body.category_id,
                    type: req.body.type,
                    amount: Number(req.body.amount),
                    transaction_date: req.body.transaction_date,
                    description: req.body.description?.trim() || null,
                    receipt_url: receiptPath
                })
                .eq('id', req.params.id)
                .eq('user_id', req.user.id)
                .select('*, categories(name)')
                .single();

            if (error) throw error;

            if (
                existing.receipt_url &&
                existing.receipt_url !== receiptPath
            ) {
                await deleteReceipt(req, existing.receipt_url);
            }

            res.json({
                message: 'Transaction updated successfully.',
                transaction: data
            });

        } catch (error) {
            if (newReceiptPath) {
                await deleteReceipt(req, newReceiptPath);
            }

            res.status(400).json({
                message: error.message
            });
        }
    }
);

// DELETE TRANSACTION

app.delete('/api/transactions/:id', verifyUser, async (req, res) => {
    try {
        const { data: existing, error: fetchError } = await req.db
            .from('transaction')
            .select('receipt_url')
            .eq('id', req.params.id)
            .eq('user_id', req.user.id)
            .single();

        if (fetchError) throw fetchError;

        const { error } = await req.db
            .from('transaction')
            .delete()
            .eq('id', req.params.id)
            .eq('user_id', req.user.id);

        if (error) throw error;

        if (existing.receipt_url) {
            await deleteReceipt(req, existing.receipt_url);
        }

        res.json({
            message: 'Transaction deleted successfully.'
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// SECURE RECEIPT URL

app.get('/api/receipts', verifyUser, async (req, res) => {
    try {
        const filePath = req.query.path;

        if (
            !filePath ||
            !filePath.startsWith(req.user.id + '/')
        ) {
            return res.status(403).json({
                message: 'You cannot access this receipt.'
            });
        }

        const { data, error } = await req.db.storage
            .from('receipts')
            .createSignedUrl(filePath, 60);

        if (error) throw error;

        res.json({
            url: data.signedUrl
        });

    } catch (error) {
        res.status(400).json({
            message: error.message
        });
    }
});

// ERROR HANDLER

app.use((error, req, res, next) => {
    res.status(400).json({
        message: error.message || 'Something went wrong.'
    });
});

// START SERVER

app.listen(PORT, () => {
    console.log('Tracker7 server running on port ' + PORT);
});