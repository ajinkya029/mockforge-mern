const mongoose = require('mongoose');

async function connectDB(uri = 'mongodb://127.0.0.1:27017/mockforge') {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.name}`);
  return mongoose.connection;
}

module.exports = { connectDB };
