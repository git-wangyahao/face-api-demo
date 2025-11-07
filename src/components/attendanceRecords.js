/**
 * 打卡记录组件
 * 负责渲染和管理打卡记录
 */

/**
 * 渲染打卡记录
 * @param {Array} records - 打卡记录数组
 */
export function renderAttendanceRecords(records = []) {
  // 获取表格体
  const recordsBody = document.getElementById('records-body');
  
  if (!recordsBody) {
    console.error('找不到打卡记录表格');
    return;
  }
  
  // 清空表格
  recordsBody.innerHTML = '';
  
  // 如果没有记录，显示空状态
  if (records.length === 0) {
    const emptyRow = document.createElement('tr');
    emptyRow.innerHTML = `
      <td colspan="3" class="empty-state">暂无打卡记录</td>
    `;
    recordsBody.appendChild(emptyRow);
    return;
  }
  
  // 按日期和时间排序（最新的在前）
  const sortedRecords = [...records].sort((a, b) => {
    const dateA = new Date(`${a.date} ${a.time}`);
    const dateB = new Date(`${b.date} ${b.time}`);
    return dateB - dateA;
  });
  
  // 渲染记录
  sortedRecords.forEach(record => {
    const row = document.createElement('tr');
    
    // 根据状态设置行样式
    if (record.status === '迟到' || record.status === '早退') {
      row.classList.add('warning');
    } else if (record.status === '缺勤') {
      row.classList.add('danger');
    }
    
    row.innerHTML = `
      <td>${record.date}</td>
      <td>${record.time}</td>
      <td>${record.status}</td>
    `;
    
    recordsBody.appendChild(row);
  });
}

/**
 * 添加新的打卡记录
 * @param {Object} record - 打卡记录
 */
export function addAttendanceRecord(record) {
  if (!record) return;
  
  // 获取表格体
  const recordsBody = document.getElementById('records-body');
  
  if (!recordsBody) {
    console.error('找不到打卡记录表格');
    return;
  }
  
  // 移除空状态（如果存在）
  const emptyState = recordsBody.querySelector('.empty-state');
  if (emptyState) {
    emptyState.parentElement.remove();
  }
  
  // 创建新行
  const row = document.createElement('tr');
  
  // 根据状态设置行样式
  if (record.status === '迟到' || record.status === '早退') {
    row.classList.add('warning');
  } else if (record.status === '缺勤') {
    row.classList.add('danger');
  }
  
  row.innerHTML = `
    <td>${record.date}</td>
    <td>${record.time}</td>
    <td>${record.status}</td>
  `;
  
  // 添加到表格顶部
  recordsBody.insertBefore(row, recordsBody.firstChild);
  
  // 添加高亮效果
  row.classList.add('highlight');
  
  // 移除高亮效果
  setTimeout(() => {
    row.classList.remove('highlight');
  }, 2000);
}

/**
 * 过滤打卡记录
 * @param {Array} records - 打卡记录数组
 * @param {Object} filters - 过滤条件
 * @param {string} filters.startDate - 开始日期
 * @param {string} filters.endDate - 结束日期
 * @param {string} filters.status - 状态
 * @returns {Array} - 过滤后的记录
 */
export function filterAttendanceRecords(records = [], filters = {}) {
  if (!records.length) return [];
  
  return records.filter(record => {
    // 日期过滤
    if (filters.startDate && new Date(record.date) < new Date(filters.startDate)) {
      return false;
    }
    
    if (filters.endDate && new Date(record.date) > new Date(filters.endDate)) {
      return false;
    }
    
    // 状态过滤
    if (filters.status && record.status !== filters.status) {
      return false;
    }
    
    return true;
  });
}