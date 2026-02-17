import express from "express";
import bodyParser from "body-parser";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import multer from 'multer';
import pg from 'pg';
import fs, { unlink } from 'fs';
import path from 'path';
import dotenv from "dotenv";
import { register } from "module";
import bcrypt from "bcrypt";
import Stripe from "stripe";
dotenv.config();

const today = new Date();
const stripe = new Stripe(process.env.STRIPE_KEY);
const app = express();
const port = 3000;
const saltRounds = 10;
let y = [];
let coaches = [];
let martialArts = [];
let classes = [];
let s3_path = "https://bucket-1zer.s3.us-east-1.amazonaws.com/";
let error = null;
app.locals.is_loggedIn = 0;
app.locals.user = null;
app.locals.user_classes = [];
app.locals.items = [];
app.locals.adminLogged_in = 0;
app.locals.adminClass_id = null;
app.locals.ClassEdit = 0;
app.locals.art_edit = 0;
app.locals.coach_edit = 0;
const formattedDate = new Intl.DateTimeFormat('en-US').format(today);

const db = new pg.Client({
  user: process.env.USER,
  host: process.env.HOST,
  database: process.env.DB,
  password: process.env.PW,
  port: process.env.PN,
});
db.connect();

const directoryPath = 'img'; // Replace 'your_folder_name'
function Getuploadedobject() {
    return (fs.readdirSync(directoryPath, (err, files) => {
    if (err) {
        console.error("Error reading directory:", err);
        return;
    }

    // 'files' is an array of filenames (strings) in the directory
    //console.log("Filenames in directory:");
    //console.log(y);
    //files.forEach(file => {
    return files;
    }));
};


async function S3Upload(filename) {
const client = new S3Client({region: "us-east-1"});
const filestream = fs.createReadStream("img/"+filename);
const input = {
    Bucket: 'bucket-1zer',
    Key: filename,
    Body: filestream
};
const command = new PutObjectCommand(input);
const response = await client.send(command);

//console.log("response: ", response, " ", "filestream: ", filestream)
};
async function S3Delete(filename) {
  const client = new S3Client({ region: "us-east-1" });

  const input = {
    Bucket: "bucket-1zer",
    Key: filename
  };

  try {
    await client.send(new DeleteObjectCommand(input));
    console.log("File deleted successfully:", filename);
  } catch (err) {
    console.error("Error deleting file:", err);
  }
}

//S3Upload(Getuploadedobject()[0]);

async function dbwrite(martialArt, summary, imgPath) {
            try {
                await db.query('INSERT INTO classes_offered (art_form, art_description, img_url) VALUES ($1, $2, $3);', [martialArt, summary, imgPath]);
               
            } catch(err) {
                console.log(err);
            }         
};    


async function dbwrite2(Fn, Ln, artForm, martial_bg, img_url) {
            try {
                await db.query('INSERT INTO Coaches (firstname, lastname, artform, martial_bg, img_url) VALUES ($1, $2, $3, $4, $5);', [Fn, Ln, artForm, martial_bg, img_url]);
               
            } catch(err) {
                console.log(err);
            }         
}; 


async function dbwrite3(ClassName, ClassDesc, price, ClassType, PriceID, Martial, Duration) {
            try {
                await db.query('INSERT INTO classes (classname, classdesc, price, class_type, price_id, artform, class_length) VALUES ($1, $2, $3, $4, $5, $6, $7);', [ClassName, ClassDesc, price, ClassType, PriceID, Martial, Duration]);
               
            } catch(err) {
                console.log(err);
            }         
}; 

app.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  (req, res) => {
    const sig = req.headers["stripe-signature"];
    let event;

    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        sig,
        process.env.WEB_HOOKS_KEY
      );
    } catch (err) {
      console.error("Webhook signature failed", err.message);
      return res.status(400).send("Webhook Error");
    }

    // ✅ ONE-TIME PAYMENT SUCCESS
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      console.log("✅ PAYMENT SUCCESS");
      console.log("Session ID:", session.id);
      console.log("Customer:", session.customer);

      // 👉 mark order as PAID in database here
    }

    // ✅ SUBSCRIPTION PAYMENT SUCCESS
    if (event.type === "invoice.payment_succeeded") {
      const invoice = event.data.object;

      console.log("✅ SUBSCRIPTION PAYMENT SUCCESS");
      console.log("Invoice:", invoice.id);
    }

    // ❌ PAYMENT FAILED
    if (event.type === "invoice.payment_failed") {
      console.log("❌ PAYMENT FAILED");
    }

    res.json({ received: true });
});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.use('/img', express.static('img'));

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        // Specify the directory where images will be saved
        cb(null, 'img/');
    },
    filename: function (req, file, cb) {
        // Use the original file name or generate a unique one
        cb(null, file.originalname);
    }
});

const upload = multer({ storage: storage });
console.log(today);

app.get('/', async (req, res) =>
{
    try {
    const result = await db.query('SELECT * FROM classes_offered');
    martialArts = result.rows;
    res.render('index.ejs', {martialArts: martialArts});
  } catch(err) {
    res.redirect('/');
  }
});

app.get('/Coaches', async (req, res) =>
{
    app.locals.coach_edit = 0;
    try {
        const result = await db.query('SELECT * FROM coaches');
        coaches = result.rows;
    res.render('Coaches.ejs', {coaches: coaches});
    } catch(err) {
        res.redirect('/Coaches');
    }
});

app.get('/classes_per_art/:artform', async (req, res) => 
{
    let artform = req.params.artform;
    let img_urls = [];
    try {
        const result = await db.query("SELECT * FROM classes WHERE artform = $1", [artform]);
        classes = result.rows;
        for (let i = 0; i < classes.length; i++) {
            let art = classes[i].artform;
            let img = await db.query("SELECT img_url FROM classes_offered WHERE art_form = $1", [artform]);
            img_urls.push(img.rows[0].img_url);
            //console.log(classes[i].artform);
        };
        res.render("classes_per_art.ejs", {classes: result.rows, ClassType: artform, img_urls: img_urls })
    } catch(err) {
        console.log(err);
    }
});

app.get('/CoachUpload', (req, res) =>
{
    res.render('CoachUpload.ejs')
});

app.get('/Classes', async (req, res) =>
{    

    let img_urls = [];
    let id = 1;
    try {
        const result = await db.query('SELECT * FROM classes');
        classes = result.rows;
       for (let i = 0; i < classes.length; i++) {
            let art = classes[i].artform;
            let img = await db.query("SELECT img_url FROM classes_offered WHERE art_form = $1", [art]);
            img_urls.push(img.rows[0].img_url);
            //console.log(classes[i].artform);
        };
        console.log(img_urls);

        
        res.render('Classes.ejs', {classes: classes, img_urls: img_urls});
    } catch(err) {
        res.redirect('/');
    }
    
});

app.get("/Login", async (req, res) =>
{
    res.render("Login.ejs", {error: null})
});

app.get("/Register", (req, res) =>
{
    res.render("Register.ejs", {error: null})
});

app.get("/CoachBio/:id", async (req, res) => {
    
    //console.log(req.body);
    let coachbio = coaches.find(item => item.id == req.params.id);
    res.render("coachbio.ejs", {coachbio: coachbio})
});

app.post("/NewUser", async (req, res) => {
    //console.log(req.body);
    let hashed_pw = null;
    if (req.body.pwd[0] != req.body.pwd[1]) {
        return res.render('Register.ejs', {error: "Passwords Does Not Match"});
    };
    bcrypt.hash(req.body.pwd[0], saltRounds, async (err, hash) => {
    if (err) {
        console.error("Error hashing password:", err);
    } else {
        //hashed_pw = hash;
        //console.log(req.body.pwd[0] +":" + hash);
    try {
    await db.query('INSERT INTO customers (firstname, lastname, email, pwd) VALUES ($1, $2, $3, $4);', [req.body.FName, req.body.LName, req.body.email, hash]);   
    } catch(err) {
    if (err.code == "23505") {
        return res.render('Register.ejs', {error: "The email entered exists already. Login instead?"});
    }
}; 
    }}); 
    console.log("Tokoosss");
    res.redirect('/');
});

app.post("/UserLogin", async (req, res) => 
    {
        const email = req.body.email;
        const pwd = req.body.pwd;
        try {
        const result = await db.query("SELECT * FROM customers WHERE email = $1", [email]);
        let the_user = result.rows[0];
        if (result.rows.length <= 0) {
            return res.render("Login.ejs", {error: "This Email Does Not Exist. Register Instead?"});
        } else {
            bcrypt.compare(pwd, result.rows[0].pwd, (err, result) => {
            if (err) {
                console.error("Error hashing password:", err);
            } else {
                if (result) {
                    app.locals.is_loggedIn = 1;
                    app.locals.user = the_user;
                return res.redirect("/dashboard");
                } else {
                return res.render("Login.ejs", {error: "Incorrect Password!"});
                };
                 
            }});
        };
        
        } catch(err) {
            console.log(err);
        };
});

app.get('/Logout', (req, res) => {
    app.locals.is_loggedIn = 0;
    app.locals.adminLogged_in  = 0;
    app.locals.user = null;
    app.locals.user_classes = [];
    app.locals.coach_edit = 0;
    res.redirect('/');
});

app.post("/create-checkout-session", async (req, res) => {
    //const price = Number(req.body.price);
    console.log(req.body);
    const today = new Date();
    if (app.locals.is_loggedIn == 0){
        return res.render("Login.ejs", {error: "You must log in order to make purchases."});
    };
    let today_formated = new Intl.DateTimeFormat('en-US').format(today);
    let end = null;
    let customer_id = Number(req.body.user_id);
    let class_id = Number(req.body.class_id);
    let money_type = "subscription";
    if (req.body.price[1] == "One-time"){
        money_type = "payment";
        today.setDate(today.getDate() + (Number(req.body.duration) * 7));        
        end = new Intl.DateTimeFormat('en-US').format(today);
    };
    app.locals.items = [customer_id, class_id, today_formated, end];
    try {
        const session = await stripe.checkout.sessions.create({
            mode: money_type,
            payment_method_types: ["card"],
            line_items: [{
                price: req.body.price[0],
                quantity: 1,
        }],
            success_url: "http://localhost:3000/success?session_id={CHECKOUT_SESSION_ID}",
            cancel_url: "http://localhost:3000/cancel",
        });

        return res.redirect(303, session.url);

    } catch (err) {
        return res.status(500).send(err.message);
    } 

});

app.get("/success", async (req, res) =>{
    const sessionId = req.query.session_id;
    let result = null;
    if (!sessionId){
        return res.send("No session ID")
    }
    const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (session.payment_status === "paid") {
    result = "Payment successful! 🎉";
        try {
            await db.query('INSERT INTO purchase (customer_id, class_id, purchase_date, purchase_end_date) VALUES ($1, $2, $3, $4);', app.locals.items);

        } catch(err) {
            console.log(err);
        }
        app.locals.items = [];
    res.render("success.ejs", {result: result});
  } else {
    app.locals.items = [];
    result = "Payment Failed!";
    res.render("success.ejs", {result: result});
  }
});

app.get("/dashboard", async (req, res) => {
    if (app.locals.is_loggedIn == 1) {
        let user_data = [];
        let img_url = [];
        let coachImgurl = [];
    try {
        const classes = await db.query('SELECT * FROM classes');
        let result = await db.query("SELECT * FROM purchase WHERE customer_id = $1", [app.locals.user.id]);
        for (let i = 0; i < result.rows.length; i++){
            for (let j = 0; j < classes.rows.length; j++){
                if (classes.rows[j].id == result.rows[i].class_id){
                    user_data.push(classes.rows[j])
                }
            }

        }
        console.log(user_data);
        
        for (let i=0; i < user_data.length; i++){
            let img = await db.query("SELECT img_url FROM classes_offered WHERE art_form = $1", [user_data[i].artform]);
            let coachdata = await db.query("SELECT * FROM coaches WHERE id = $1", [user_data[i].classcoach]);
            img_url.push(img.rows[0].img_url);
            coachImgurl.push(coachdata.rows[0]);
            console.log(img_url);
        }
        app.locals.user_classes = user_data.map(item => item.id);
        res.render('dashboard.ejs', {user_data: user_data, user_classes: result.rows, img_url: img_url, coachdata: coachImgurl});
    } catch(err) {
        console.log(err);
    }
}
});


/*=============ADMINISTRATOR SIDE.============*/

//Register New Administrator.

app.get("/AdminRegister", (req, res) =>
{
    res.render("AdminRegister.ejs", {error: null})
});

app.post("/Newadmin", async (req, res) => {
    //console.log(req.body);
    let hashed_pw = null;
    if (req.body.pwd[0] != req.body.pwd[1]) {
        return res.render('Register.ejs', {error: "Passwords Does Not Match"});
    };
    bcrypt.hash(req.body.pwd[0], saltRounds, async (err, hash) => {
    if (err) {
        console.error("Error hashing password:", err);
    } else {
        //hashed_pw = hash;
        //console.log(req.body.pwd[0] +":" + hash);
    try {
    await db.query('INSERT INTO admins (firstname, lastname, email, pwd) VALUES ($1, $2, $3, $4);', [req.body.FName, req.body.LName, req.body.email, hash]);   
    } catch(err) {
    if (err.code == "23505") {
        return res.render('Register.ejs', {error: "The email entered exists already. Login instead?"});
    }
}; 
    }}); 
    console.log("Tokoosss");
    res.redirect('/');
});

//Login as an Admin.

app.get("/administrator", async (req, res) => {
    app.locals.is_loggedIn = 0;
    res.render("AdminLogin.ejs")
});

app.post("/adminLogin", async (req, res) => {
        
        const email = req.body.email;
        const pwd = req.body.pwd;
        try {
        const result = await db.query("SELECT * FROM admins WHERE email = $1", [email]);
        let the_user = result.rows[0];
        if (result.rows.length <= 0) {
            return res.render("AdminLogin.ejs", {error: "This Email Does Not Exist. Register Instead?"});
        } else {
            bcrypt.compare(pwd, result.rows[0].pwd, (err, result) => {
            if (err) {
                console.error("Error hashing password:", err);
            } else {
                if (result) {
                    app.locals.adminLogged_in  = 1;
                return res.redirect("/");
                } else {
                return res.render("AdminLogin.ejs", {error: "Incorrect Password!"});
                };
                 
            }});
        };
        
        } catch(err) {
            console.log(err);
        };
    

});

//Create New Class

app.get('/CreateClass', async (req, res) =>
{
    if (app.locals.adminLogged_in  = 1){
    //console.log(martialArts);
    app.locals.ClassEdit = 0;
    let coach = await db.query("SELECT * FROM coaches");
    let coaches = coach.rows;
    console.log(coaches);
    const martials = martialArts.map(item => item.art_form);
    //console.log(martials);
    res.render('CreateClass.ejs', {martials: martials, coaches: coaches})};
});

app.post("/CreateNewClass", async(req, res) => {
    console.log(req.body);
    const coach = JSON.parse(req.body.AssignedCoach);
    let CoachName = coach.firstname + " " + coach.lastname;
    let duration = null;
    if (!req.body.Duration == 'Null'){
        duration = req.body.Duration
    };
    dbwrite3(req.body.ClassName, req.body.ClassDesc, req.body.price, req.body.ClassType, req.body.PriceID, req.body.Martial, duration, coach.id, CoachName);
    console.log(req.body);
    res.redirect('/Classes')
});

app.get("/EditClass/:id", async (req, res) => {
    if (app.locals.adminLogged_in  = 1){
    console.log(req.params.id);
    app.locals.ClassEdit = 1;
    const martials = martialArts.map(item => item.art_form);
    const classes = await db.query('SELECT * FROM classes WHERE id = $1', [req.params.id]);
    let coach = await db.query("SELECT * FROM coaches");
    let coaches = coach.rows;
    let the_class = classes.rows[0];
    console.log(the_class);
    res.render('CreateClass.ejs', {the_class: the_class, martials: martials, coaches: coaches})
    };
});

app.post("/EditClass", async (req, res) => {
  const coach = JSON.parse(req.body.AssignedCoach)
  //console.log(coach);
  let duration = null;
  let CoachName = coach.firstname + " " + coach.lastname;
  if (req.body.Duration != 'Null'){
    duration = req.body.Duration;
  };
  let class_id = Number(req.body.class_id);
  await db.query('UPDATE classes SET classname = $1 WHERE id = $2;', [req.body.ClassName, class_id]);
  await db.query('UPDATE classes SET classdesc = $1 WHERE id = $2;', [req.body.ClassDesc, class_id]);
  await db.query('UPDATE classes SET price = $1 WHERE id = $2;', [req.body.price, class_id]);
  await db.query('UPDATE classes SET class_type = $1 WHERE id = $2;', [req.body.ClassType, class_id]);
  await db.query('UPDATE classes SET price_id = $1 WHERE id = $2;', [req.body.PriceID, class_id]);
  await db.query('UPDATE classes SET artform = $1 WHERE id = $2;', [req.body.Martial, class_id]);
  await db.query('UPDATE classes SET class_length = $1 WHERE id = $2;', [duration, class_id]);
  await db.query('UPDATE classes SET classcoach = $1 WHERE id = $2;', [coach.id, class_id]);
  await db.query('UPDATE classes SET coachname = $1 WHERE id = $2;', [CoachName, class_id]);
  res.redirect('/Classes')
});

app.get("/Delete/:id", async (req, res) => {
if (app.locals.adminLogged_in  = 1){
await db.query("DELETE FROM purchase WHERE class_id = $1;", [Number(req.params.id)]);
await db.query("DELETE FROM classes WHERE id = $1;", [Number(req.params.id)]);
res.redirect("/Classes")};
});

//Add New Coach

app.get('/CoachUpload', (req, res) =>
{
    if (app.locals.adminLogged_in  = 1){
    res.render('CoachUpload.ejs')};
});

app.post("/uploadCoachPic", upload.single('image'), async (req, res) => {
    console.log(req.body);
    let k = Getuploadedobject()[0];
    await S3Upload(k);
    // Upload to database
    dbwrite2(req.body.Fn, req.body.Ln, req.body.Martial_Art, req.body.Background, s3_path+k);
    // Clear Img
    fs.unlinkSync('img/'+ k, (err => {
        if (err) console.log(err);
        else {
            console.log("\nDeleted file: " + k);
        }
    }));
    res.redirect('/Coaches'); 
});

app.get("/Editcoach/:id", async (req, res) => {
    if (app.locals.adminLogged_in  = 1){
        app.locals.coach_edit = 1;
        let the_coach = await db.query('SELECT * FROM coaches WHERE id = $1', [req.params.id]);
        res.render("CoachUpload.ejs", {the_coach: the_coach.rows[0]})
    };
});

app.post("/EditCoach", async (req, res) => {
    let coach_id = Number(req.body.id);
    await db.query('UPDATE coaches SET firstname = $1 WHERE id = $2;', [req.body.Fn, coach_id]);
    await db.query('UPDATE coaches SET lastname = $1 WHERE id = $2;', [req.body.Ln, coach_id]);
    await db.query('UPDATE coaches SET artform = $1 WHERE id = $2;', [req.body.Martial_Art, coach_id]);
    await db.query('UPDATE coaches SET martial_bg = $1 WHERE id = $2;', [req.body.Background, coach_id]);
    app.locals.coach_edit = 0;
    res.redirect("/Coaches");
});

app.get("/DeleteCoach/:id", async (req, res) => {
    await db.query ('UPDATE classes SET coachname = $1 WHERE classcoach = $2;', ["", Number(req.params.id)]);
    await db.query('DELETE FROM coaches WHERE id = $1;', [Number(req.params.id)]);
    res.redirect("/Coaches");

});

//Add Edit and Delete Martial Art

app.get('/New_art', (req, res) =>
{
    app.locals.art_edit = 0;
    if (app.locals.adminLogged_in  = 1){
    res.render('adminpage.ejs')
    };
});

app.post('/ArtPic', upload.single('image'), async (req, res) => {
    console.log(req.body.Martial_Art);
    //console.log(req.file);
    let k = Getuploadedobject()[0];
    await S3Upload(k);

    // Upload to database
    dbwrite(req.body.Martial_Art, req.body.Summary, s3_path+k);
    // Clear Img
    fs.unlinkSync('img/'+ k, (err => {
        if (err) console.log(err);
        else {
            console.log("\nDeleted file: " + k);
        }
    }));

    res.redirect('/')
});

app.get("/EditMartials/:id", async (req, res) => {
    if (app.locals.adminLogged_in  = 1){
    app.locals.art_edit = 1;
    let the_art = await db.query('SELECT * FROM classes_offered WHERE id = $1', [req.params.id]);
    //console.log(the_art.rows[0].art_form);
    res.render("adminpage.ejs", {the_art: the_art.rows[0], art_name: the_art.rows[0].art_form});};
});

app.post("/EditMartials", async (req, res) => {
    let art_id = Number(req.body.id);
    console.log(req.body);
    //await db.query('UPDATE classes SET artform = $1 WHERE artform = $2;', [req.body.Martial_Art, req.body.artName]);
    await db.query('UPDATE classes_offered SET art_form = $1 WHERE id = $2;', [req.body.Martial_Art, art_id]);
    await db.query('UPDATE classes_offered SET art_description = $1 WHERE id = $2;', [req.body.Summary, art_id]);
    res.redirect("/")
});

app.get("/DeleteMartials/:id", async(req, res) => {
if (app.locals.adminLogged_in  = 1){
    let trial = await db.query("SELECT img_url FROM classes_offered WHERE id = $1;", [Number(req.params.id)]);
    let link = trial.rows[0].img_url;
    let ImageName = link.replace(s3_path, "");
    S3Delete(ImageName);
    await db.query("DELETE FROM classes_offered WHERE id = $1;", [Number(req.params.id)]);
res.redirect('/')};
});

app.listen(port, () => {
    console.log(`Server running on port ${port}`);
});
  