import { Server } from 'socket.io';

type TimeSlot = {
  day: number;
  hour: number;
};

type UserAvailability = {
  userId: string;
  userName: string;
  availableSlots: TimeSlot[];
};

// 存储所有项目的用户可用性数据，按项目ID分组
const projectData: Map<string, Map<string, UserAvailability>> = new Map();

export const setupSocket = (io: Server) => {
  io.on('connection', (socket) => {
    console.log('Client connected:', socket.id);
    
    // 处理用户加入
    socket.on('user-join', (data: { userName: string; projectId: string }) => {
      const { userName, projectId } = data;
      
      // 为项目创建数据存储（如果不存在）
      if (!projectData.has(projectId)) {
        projectData.set(projectId, new Map());
      }
      
      const projectUsers = projectData.get(projectId)!;
      
      // 创建新用户
      const newUser: UserAvailability = {
        userId: socket.id,
        userName,
        availableSlots: []
      };
      
      // 存储用户数据到项目中
      projectUsers.set(socket.id, newUser);
      
      // 将用户加入项目房间
      socket.join(projectId);
      
      // 向项目内所有用户广播更新后的用户列表
      broadcastProjectUpdate(io, projectId);
      
      // 向新用户发送当前项目的所有用户数据
      socket.emit('availability-update', Array.from(projectUsers.values()));
      
      console.log(`User ${userName} joined project ${projectId} with socket ID: ${socket.id}`);
    });

    // 处理可用性变化
    socket.on('availability-change', (data: { projectId: string; availableSlots: TimeSlot[] }) => {
      const { projectId, availableSlots } = data;
      
      const projectUsers = projectData.get(projectId);
      if (projectUsers) {
        const user = projectUsers.get(socket.id);
        if (user) {
          user.availableSlots = availableSlots;
          projectUsers.set(socket.id, user);
          
          // 向项目内所有用户广播更新
          broadcastProjectUpdate(io, projectId);
          
          console.log(`User ${user.userName} updated availability in project ${projectId}: ${availableSlots.length} slots`);
        }
      }
    });

    // 处理清空项目数据
    socket.on('clear-project', (data: { projectId: string }) => {
      const { projectId } = data;
      
      const projectUsers = projectData.get(projectId);
      if (projectUsers) {
        // 清空所有用户的可用性数据
        projectUsers.forEach(user => {
          user.availableSlots = [];
        });
        
        // 向项目内所有用户广播更新
        broadcastProjectUpdate(io, projectId);
        
        console.log(`Project ${projectId} data cleared by user ${socket.id}`);
      }
    });

    // 处理断开连接
    socket.on('disconnect', () => {
      // 找到用户所在的项目并移除用户
      for (const [projectId, projectUsers] of projectData.entries()) {
        const user = projectUsers.get(socket.id);
        if (user) {
          console.log(`User ${user.userName} disconnected from project ${projectId}:`, socket.id);
          // 移除用户数据
          projectUsers.delete(socket.id);
          
          // 如果项目没有用户了，删除项目数据
          if (projectUsers.size === 0) {
            projectData.delete(projectId);
          } else {
            // 向项目内其他用户广播更新
            broadcastProjectUpdate(io, projectId);
          }
          break;
        }
      }
    });

    // 发送欢迎消息
    socket.emit('message', {
      text: '欢迎来到时间协调工具！',
      senderId: 'system',
      timestamp: new Date().toISOString(),
    });
  });
};

// 向项目内所有用户广播可用性更新
function broadcastProjectUpdate(io: Server, projectId: string) {
  const projectUsers = projectData.get(projectId);
  if (projectUsers) {
    const allUsers = Array.from(projectUsers.values());
    io.to(projectId).emit('availability-update', allUsers);
  }
}