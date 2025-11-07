/**
 * UI工具类
 * 负责处理界面切换和导航
 */

/**
 * 显示指定的部分，隐藏其他部分
 * @param {string} sectionId - 要显示的部分的ID
 */
export function showSection(sectionId) {
  // 获取所有部分
  const sections = document.querySelectorAll('.section');
  
  // 隐藏所有部分
  sections.forEach(section => {
    section.classList.add('hidden');
  });
  
  // 显示指定部分
  const targetSection = document.getElementById(sectionId);
  if (targetSection) {
    targetSection.classList.remove('hidden');
    
    // 更新导航栏活动状态
    updateNavActiveState(sectionId);
  }
}

/**
 * 更新导航栏活动状态
 * @param {string} sectionId - 当前活动部分的ID
 */
function updateNavActiveState(sectionId) {
  // 获取所有导航项
  const navItems = document.querySelectorAll('.nav-item');
  
  // 移除所有活动状态
  navItems.forEach(item => {
    item.classList.remove('active');
  });
  
  // 设置当前活动项
  const activeNavItem = document.querySelector(`.nav-item[data-target="${sectionId}"]`);
  if (activeNavItem) {
    activeNavItem.classList.add('active');
  }
}

/**
 * 设置导航
 * 为导航项添加点击事件
 */
export function setupNavigation() {
  // 获取所有导航项
  const navItems = document.querySelectorAll('.nav-item');
  
  // 为每个导航项添加点击事件
  navItems.forEach(item => {
    item.addEventListener('click', () => {
      const targetSectionId = item.getAttribute('data-target');
      if (targetSectionId) {
        showSection(targetSectionId);
      }
    });
  });
}

/**
 * 显示加载中状态
 * @param {HTMLElement} element - 要显示加载状态的元素
 * @param {boolean} isLoading - 是否正在加载
 */
export function showLoading(element, isLoading = true) {
  if (!element) return;
  
  if (isLoading) {
    // 添加加载中类
    element.classList.add('loading');
    
    // 禁用元素
    if (element.tagName === 'BUTTON') {
      element.disabled = true;
    }
    
    // 保存原始文本
    if (!element.hasAttribute('data-original-text')) {
      element.setAttribute('data-original-text', element.textContent);
    }
    
    // 设置加载中文本
    element.textContent = '加载中...';
  } else {
    // 移除加载中类
    element.classList.remove('loading');
    
    // 启用元素
    if (element.tagName === 'BUTTON') {
      element.disabled = false;
    }
    
    // 恢复原始文本
    if (element.hasAttribute('data-original-text')) {
      element.textContent = element.getAttribute('data-original-text');
    }
  }
}

/**
 * 显示提示消息
 * @param {string} message - 消息内容
 * @param {string} type - 消息类型（success, error, info, warning）
 * @param {number} duration - 显示时长（毫秒），默认为3000
 */
export function showToast(message, type = 'info', duration = 3000) {
  // 创建toast元素
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  
  // 添加到文档
  document.body.appendChild(toast);
  
  // 显示toast
  setTimeout(() => {
    toast.classList.add('show');
  }, 10);
  
  // 设置定时器，自动移除toast
  setTimeout(() => {
    toast.classList.remove('show');
    
    // 动画结束后移除元素
    setTimeout(() => {
      document.body.removeChild(toast);
    }, 300);
  }, duration);
}