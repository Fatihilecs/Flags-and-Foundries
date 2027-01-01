const express = require("express");
const app=express();
app.use(express.static("out",{index:"index.html",redirect:false}));
const port=Number(process.env.PORT||8080);
app.listen(port,"127.0.0.1",()=>console.log("Community build http://127.0.0.1:"+port+"/"));
