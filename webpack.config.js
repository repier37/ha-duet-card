const path = require('path');

module.exports = {
    entry: './src/index.tsx',
    output: {
        filename: 'duet-card.js',
        // optional parts (3D view) in their own file, loaded next to duet-card.js
        chunkFilename: 'duet-card-[name].[contenthash:8].js',
        path: path.resolve(__dirname, 'dist'),
        // ES module: HA loads the card as a module, so import.meta.url gives
        // the folder of duet-card.js to load the other files from
        module: true,
        publicPath: 'auto',
        clean: { keep: /index\.html$/ },
    },
    optimization: {
        // three.js stays inside the 3D view file (one optional file)
        splitChunks: false,
    },
    experiments: {
        outputModule: true,
    },
    resolve: {
        extensions: ['.js', '.jsx', '.ts', '.tsx']
    },
    module: {
        rules: [
          {
            test: /.(js|jsx|ts|tsx)$/,
            exclude: /node_modules/,
            use: {
              loader: "babel-loader"
            }
          },
          {
            test: /\.s[ac]ss$/i,
            use: [
              // Creates `style` nodes from JS strings
              'style-loader',
              // Translates CSS into CommonJS
              "css-loader",
              // Compiles Sass to CSS
              "sass-loader",
            ],
          },
        ]
      },
};
