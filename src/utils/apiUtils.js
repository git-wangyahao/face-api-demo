/**
 * API工具类
 * 负责处理与后端的通信
 * 
 * 注意：这是一个模拟实现，实际应用中应该连接到真实的后端API
 */

// 模拟用户数据
const MOCK_USERS = [
  {
    id: 1,
    username: 'admin',
    password: 'admin123',
    name: '管理员',
    avatar: null
  },
  {
    id: 2,
    username: 'user',
    password: 'user123',
    name: '测试用户',
    avatar: null
  }
];

// 模拟打卡记录
const MOCK_ATTENDANCE_RECORDS = {
  1: [
    {
      id: 1,
      userId: 1,
      date: '2023-10-25',
      time: '09:00:15',
      status: '正常'
    },
    {
      id: 2,
      userId: 1,
      date: '2023-10-24',
      time: '08:55:30',
      status: '正常'
    },
    {
      id: 3,
      userId: 1,
      date: '2023-10-23',
      time: '09:10:45',
      status: '迟到'
    }
  ],
  2: [
    {
      id: 4,
      userId: 2,
      date: '2023-10-25',
      time: '08:50:20',
      status: '正常'
    },
    {
      id: 5,
      userId: 2,
      date: '2023-10-24',
      time: '08:45:10',
      status: '正常'
    }
  ]
};

/**
 * 模拟API请求延迟
 * @param {number} ms - 延迟毫秒数
 * @returns {Promise<void>}
 */
const delay = (ms = 500) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * 登录
 * @param {string} username - 用户名
 * @param {string} password - 密码
 * @returns {Promise<Object>} - 用户信息
 */
export async function login(username, password) {
  // 模拟API请求延迟
  await delay(800);
  
  // 查找用户
  const user = MOCK_USERS.find(u => u.username === username && u.password === password);
  
  if (!user) {
    throw new Error('用户名或密码错误');
  }
  
  // 返回用户信息（不包含密码）
  const { password: _, ...userInfo } = user;
  return userInfo;
}

/**
 * 获取打卡记录
 * @param {number} userId - 用户ID
 * @returns {Promise<Array>} - 打卡记录列表
 */
export async function getAttendanceRecords(userId) {
  // 模拟API请求延迟
  await delay(600);
  
  // 获取用户的打卡记录
  const records = MOCK_ATTENDANCE_RECORDS[userId] || [];
  
  return [...records]; // 返回记录的副本
}

/**
 * 提交打卡
 * @param {number} userId - 用户ID
 * @param {string} faceData - 人脸数据（Base64编码）
 * @returns {Promise<Object>} - 打卡结果
 */
export async function submitAttendance(userId, faceData) {
  // 模拟API请求延迟
  await delay(1200);
  
  // 模拟打卡成功
  const now = new Date();
  const record = {
    id: Math.floor(Math.random() * 10000),
    userId,
    date: now.toLocaleDateString(),
    time: now.toLocaleTimeString(),
    status: '正常'
  };
  
  // 添加到模拟数据中
  if (!MOCK_ATTENDANCE_RECORDS[userId]) {
    MOCK_ATTENDANCE_RECORDS[userId] = [];
  }
  MOCK_ATTENDANCE_RECORDS[userId].unshift(record);
  
  return {
    success: true,
    record
  };
}

/**
 * 注册人脸
 * @param {number} userId - 用户ID
 * @param {string} faceData - 人脸数据（Base64编码）
 * @returns {Promise<Object>} - 注册结果
 */
export async function registerFace(userId, faceData) {
  // 模拟API请求延迟
  await delay(1500);
  
  // 模拟注册成功
  return {
    success: true,
    message: '人脸注册成功'
  };
}

/**
 * 获取用户信息
 * @param {number} userId - 用户ID
 * @returns {Promise<Object>} - 用户信息
 */
export async function getUserInfo(userId) {
  // 模拟API请求延迟
  await delay(500);
  
  // 查找用户
  const user = MOCK_USERS.find(u => u.id === userId);
  
  if (!user) {
    throw new Error('用户不存在');
  }
  
  // 返回用户信息（不包含密码）
  const { password: _, ...userInfo } = user;
  return userInfo;
}