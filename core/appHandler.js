var db = require('../models')
var bCrypt = require('bcryptjs')
const { exec } = require('child_process')
const mathjs = require('mathjs')
const { XMLParser } = require("fast-xml-parser")
const Op = db.Sequelize.Op

// Secure XML parser (no entity expansion)
const parser = new XMLParser({
	ignoreAttributes: false,
	allowBooleanAttributes: true
})

/* ====================
	USER SEARCH
==================== */
module.exports.userSearch = function (req, res) {

	db.User.findOne({
		where: { login: req.body.login }
	})
		.then(user => {
			if (user) {
				res.render('app/usersearch', {
					output: {
						user: {
							name: user.name,
							id: user.id
						}
					}
				})
			} else {
				req.flash('warning', 'User not found')
				res.render('app/usersearch', { output: null })
			}
		})
		.catch(err => {
			req.flash('danger', 'Internal Error')
			res.render('app/usersearch', { output: null })
		})
}

/* ====================
	   PING
==================== */
module.exports.ping = function (req, res) {
	const addr = req.body.address;

	// Strict whitelist: IPv4 only
	if (!/^[0-9\.]{7,15}$/.test(addr)) {
		return res.render('app/ping', { output: "Invalid IP address." });
	}

	exec('ping', ['-c', '2', addr], (err, stdout, stderr) => {
		const output = stdout + stderr;
		res.render('app/ping', { output });
	});
};

/* ====================
   LIST PRODUCTS
==================== */
module.exports.listProducts = function (req, res) {
	db.Product.findAll().then(products => {
		res.render('app/products', { output: { products } })
	})
}

/* ====================
   PRODUCT SEARCH
==================== */
module.exports.productSearch = function (req, res) {
	db.Product.findAll({
		where: {
			name: { [Op.like]: `%${req.body.name}%` }
		}
	}).then(products => {
		res.render('app/products', {
			output: {
				products,
				searchTerm: req.body.name
			}
		})
	})
}

/* ====================
   MODIFY PRODUCT
==================== */
module.exports.modifyProduct = function (req, res) {
	if (!req.query.id) {
		return res.render('app/modifyproduct', { output: { product: {} } })
	}

	db.Product.findOne({
		where: { id: req.query.id }
	}).then(product => {
		res.render('app/modifyproduct', {
			output: { product: product || {} }
		})
	})
}

/* ====================
  MODIFY PRODUCT SUBMIT
==================== */
module.exports.modifyProductSubmit = function (req, res) {

	db.Product.findOne({
		where: { id: req.body.id || 0 }
	})
		.then(product => {
			if (!product) product = new db.Product()

			product.code = req.body.code
			product.name = req.body.name
			product.description = req.body.description
			product.tags = req.body.tags

			return product.save()
		})
		.then(() => {
			req.flash('success', 'Product added/modified!')
			res.redirect('/app/products')
		})
		.catch(err => {
			req.flash('danger', err)
			res.render('app/modifyproduct', { output: { product } })
		})
}

/* ====================
	 USER EDIT
==================== */
module.exports.userEdit = function (req, res) {
	res.render('app/useredit', {
		userId: req.user.id,
		userEmail: req.user.email,
		userName: req.user.name
	})
}

module.exports.userEditSubmit = function (req, res) {

	db.User.findOne({
		where: { id: req.body.id }
	})
		.then(user => {
			if (req.body.password && req.body.password.length > 0) {
				if (req.body.password === req.body.cpassword) {
					user.password = bCrypt.hashSync(req.body.password, 10)
				} else {
					req.flash('warning', 'Passwords dont match')
					return res.render('app/useredit', {
						userId: req.user.id,
						userEmail: req.user.email,
						userName: req.user.name,
					})
				}
			}

			user.email = req.body.email
			user.name = req.body.name

			return user.save()
		})
		.then(() => {
			req.flash('success', "Updated successfully")
			res.render('app/useredit', {
				userId: req.body.id,
				userEmail: req.body.email,
				userName: req.body.name,
			})
		})
}

/* ====================
	 REDIRECT
==================== */
module.exports.redirect = function (req, res) {
  const target = req.query.url;
  if (target && /^https?:\/\//.test(target)) {
  		res.send('Warning: redirecting to external site');
	} else {
		res.redirect(target);
	}
}

/* ====================
	   CALC
==================== */
module.exports.calc = function (req, res) {
	if (req.body.eqn) {
		try {
			res.render('app/calc', {
				output: mathjs.evaluate(req.body.eqn)
			})
		} catch {
			res.render('app/calc', { output: 'Invalid math expression' })
		}
	} else {
		res.render('app/calc', { output: 'Enter a valid math string like (3+3)*2' })
	}
}

/* ====================
	LIST USERS API
==================== */
module.exports.listUsersAPI = function (req, res) {
	db.User.findAll().then(users => {
		res.status(200).json({ success: true, users })
	})
}

/* ====================
  BULK PRODUCTS (SAFE)
==================== */
module.exports.bulkProducts = function (req, res) {

	if (req.files.products && req.files.products.mimetype === 'text/xml') {

		const xmlString = req.files.products.data.toString('utf8')
		const parsed = parser.parse(xmlString)

		if (!parsed || !parsed.products || !Array.isArray(parsed.products.product)) {
			return res.render('app/bulkproducts', {
				messages: { danger: 'Invalid XML structure' },
				legacy: false
			})
		}

		parsed.products.product.forEach(p => {
			const newProduct = new db.Product()
			newProduct.name = p.name || ''
			newProduct.code = p.code || ''
			newProduct.tags = p.tags || ''
			newProduct.description = p.description || ''
			newProduct.save()
		})

		return res.redirect('/app/products')

	} else {
		res.render('app/bulkproducts', { messages: { danger: 'Invalid file' }, legacy: false })
	}
}

/* ====================
  BULK PRODUCTS LEGACY
==================== */
module.exports.bulkProductsLegacy = function (req, res) {
	if (req.files.products) {

		let products;
		try {
			products = JSON.parse(req.files.products.data.toString('utf8'))
		} catch (e) {
			return res.render('app/bulkproducts', {
				messages: { danger: 'Invalid legacy JSON file' },
				legacy: true
			})
		}

		products.forEach(product => {
			const newProduct = new db.Product()
			newProduct.name = product.name
			newProduct.code = product.code
			newProduct.tags = product.tags
			newProduct.description = product.description
			newProduct.save()
		})

		res.redirect('/app/products')
	} else {
		res.render('app/bulkproducts', {
			messages: { danger: 'Invalid file' },
			legacy: true
		})
	}
}