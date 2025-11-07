# 人脸识别打卡系统

这是一个基于Web的人脸识别打卡系统，使用HTML5、CSS3和JavaScript实现，适用于移动端和桌面端浏览器。

## 功能特点

- 用户登录认证
- 人脸识别打卡
- 打卡记录查询
- 支持前后置摄像头切换
- 响应式设计，适配各种设备

## 技术栈

- HTML5 / CSS3 / JavaScript
- face-api.js (人脸识别库)
- Vite (构建工具)

## 快速开始

### 安装依赖

```bash
npm install
```

### 下载模型文件

在实际应用中，需要下载face-api.js的模型文件到`src/assets/models`目录。

```bash
mkdir -p src/assets/models
# 下载模型文件到上述目录
```

您可以从[face-api.js的GitHub仓库](https://github.com/justadudewhohacks/face-api.js/tree/master/weights)下载以下模型文件：

- tiny_face_detector_model-weights_manifest.json
- tiny_face_detector_model-shard1
- face_landmark_68_model-weights_manifest.json
- face_landmark_68_model-shard1
- face_recognition_model-weights_manifest.json
- face_recognition_model-shard1
- face_expression_model-weights_manifest.json
- face_expression_model-shard1

### 开发模式

```bash
npm run dev
```

### 构建生产版本

```bash
npm run build
```

### 预览生产版本

```bash
npm run preview
```

## 使用说明

### 登录

使用以下测试账号登录：

- 用户名：admin，密码：admin123
- 用户名：user，密码：user123

### 人脸识别打卡

1. 登录后，系统会自动请求摄像头权限
2. 将面部对准摄像头，确保光线充足
3. 点击"拍照打卡"按钮进行打卡
4. 系统会自动识别人脸并记录打卡信息

### 查看打卡记录

点击底部导航栏的"记录"选项，可以查看历史打卡记录。

## 注意事项

- 本项目仅为演示用途，实际应用中应连接到后端服务
- 人脸识别功能需要浏览器支持WebRTC和摄像头访问
- 建议在Chrome、Firefox、Safari等现代浏览器中使用
- 在iOS设备上，需要使用Safari浏览器才能访问摄像头

## 项目结构

```
├── src/                  # 源代码目录
│   ├── assets/           # 静态资源
│   │   ├── css/          # 样式文件
│   │   └── models/       # 人脸识别模型文件
│   ├── components/       # 组件
│   ├── utils/            # 工具函数
│   └── views/            # 页面视图
├── index.html            # 入口HTML
├── package.json          # 项目配置
├── vite.config.js        # Vite配置
└── README.md             # 项目说明
```

## 后续改进

- 添加人脸注册功能
- 实现管理员后台
- 添加数据统计和分析功能
- 优化人脸识别算法，提高识别准确率
- 添加地理位置打卡功能