const mongoose = require('mongoose');
const { env, assertSafeLocalDatabase } = require('./env');

const connectDB = async () => {
    try {
        assertSafeLocalDatabase(env.mongoUri, env.nodeEnv);
        const conn = await mongoose.connect(env.mongoUri);
        console.log(`✅ MongoDB Connected (${env.nodeEnv}): ${conn.connection.host}/${conn.connection.name}`);
    } catch (error) {
        console.error(`❌ MongoDB Error: ${error.message}`);
        process.exit(1);
    }
};

module.exports = connectDB;
