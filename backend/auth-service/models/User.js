const { DataTypes } = require("sequelize");
const { sequelize } = require("../config/db");

const User = sequelize.define(
    "User",
    {
        id: {
            type: DataTypes.INTEGER,
            autoIncrement: true,
            primaryKey: true
        },

        first_name: {
            type: DataTypes.STRING(60),
            allowNull: false,
        },

        middle_name: {
            type: DataTypes.STRING(60),
            allowNull: true,
        },

        last_name: {
            type: DataTypes.STRING(60),
            allowNull: false,
        },
        
        email: {
            type: DataTypes.STRING(190),
            allowNull: false,
            unique: true,
            validate: {
                isEmail: true
            }
        },

        phone_number: {
            type: DataTypes.STRING(20),
            allowNull: true
        },

        password: {
            type: DataTypes.STRING(255),
            allowNull: false
        },

        nationality: {
            type: DataTypes.STRING(80),
            allowNull: true
        },

        role: {
            type: DataTypes.ENUM("user", "admin"),
            allowNull: false,
            defaultValue: "user"
        },

        is_verified: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            defaultValue: false
        },


        created_at: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW
        },
        refresh_token_hash: {
            type: DataTypes.STRING(255),
            allowNull: true,
            defaultValue: null
        },

        refresh_token_expires_at: {
            type: DataTypes.DATE,
            allowNull: true,
            defaultValue: null
        },
    },
    {
        tableName: "users",
        timestamps: false
    }
);

module.exports = User;