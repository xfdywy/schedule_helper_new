'use client';

import { useState, useEffect } from 'react';
import { io } from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';

type TimeSlot = {
  day: number; // 0-6 (周一到周日)
  hour: number; // 0-23
};

type UserAvailability = {
  userId: string;
  userName: string;
  availableSlots: TimeSlot[];
};

export default function TimeScheduler() {
  const [socket, setSocket] = useState<any>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [userName, setUserName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [isNameSet, setIsNameSet] = useState(false);
  const [users, setUsers] = useState<UserAvailability[]>([]);
  const [myAvailability, setMyAvailability] = useState<TimeSlot[]>([]);
  const [selectedSlots, setSelectedSlots] = useState<Set<string>>(new Set());

  const weekDays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  useEffect(() => {
    const socketInstance = io({
      path: '/api/socketio',
    });

    setSocket(socketInstance);

    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    socketInstance.on('availability-update', (data: UserAvailability[]) => {
      setUsers(data);
    });

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  const handleSetName = () => {
    if (userName.trim() && projectId.trim() && socket) {
      // 验证项目ID为4位数字
      const projectIdRegex = /^\d{4}$/;
      if (!projectIdRegex.test(projectId.trim())) {
        alert('项目ID必须是4位数字');
        return;
      }
      
      setIsNameSet(true);
      socket.emit('user-join', { 
        userName: userName.trim(),
        projectId: projectId.trim()
      });
    }
  };

  const handleClearProject = () => {
    if (socket && projectId) {
      if (confirm('确定要清空当前项目的所有参与者数据吗？')) {
        socket.emit('clear-project', { projectId });
        // 清空本地数据
        setSelectedSlots(new Set());
        setMyAvailability([]);
      }
    }
  };

  const toggleTimeSlot = (day: number, hour: number) => {
    const slotKey = `${day}-${hour}`;
    const newSelectedSlots = new Set(selectedSlots);
    
    if (newSelectedSlots.has(slotKey)) {
      newSelectedSlots.delete(slotKey);
    } else {
      newSelectedSlots.add(slotKey);
    }
    
    setSelectedSlots(newSelectedSlots);
    
    const newAvailability = Array.from(newSelectedSlots).map(key => {
      const [day, hour] = key.split('-').map(Number);
      return { day, hour };
    });
    
    setMyAvailability(newAvailability);
    
    if (socket) {
      socket.emit('availability-change', {
        projectId,
        availableSlots: newAvailability
      });
    }
  };

  const getCommonAvailability = (): TimeSlot[] => {
    if (users.length === 0) return [];
    
    const allSlots = users.flatMap(user => user.availableSlots);
    const slotCounts = new Map<string, number>();
    
    allSlots.forEach(slot => {
      const key = `${slot.day}-${slot.hour}`;
      slotCounts.set(key, (slotCounts.get(key) || 0) + 1);
    });
    
    return Array.from(slotCounts.entries())
      .filter(([_, count]) => count === users.length)
      .map(([key, _]) => {
        const [day, hour] = key.split('-').map(Number);
        return { day, hour };
      });
  };

  const isSlotSelected = (day: number, hour: number) => {
    return selectedSlots.has(`${day}-${hour}`);
  };

  const isSlotCommon = (day: number, hour: number) => {
    const commonSlots = getCommonAvailability();
    return commonSlots.some(slot => slot.day === day && slot.hour === hour);
  };

  const getSlotUserCount = (day: number, hour: number) => {
    return users.filter(user => 
      user.availableSlots.some(slot => slot.day === day && slot.hour === hour)
    ).length;
  };

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-7xl mx-auto">
        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-2xl font-bold text-center">
              时间协调工具
            </CardTitle>
            <div className="flex items-center justify-center space-x-2">
              <Badge variant={isConnected ? "default" : "destructive"}>
                {isConnected ? "已连接" : "未连接"}
              </Badge>
              <span className="text-sm text-muted-foreground">
                当前用户: {users.length} 人
              </span>
              {isNameSet && (
                <Badge variant="outline">
                  项目ID: {projectId}
                </Badge>
              )}
            </div>
          </CardHeader>
        </Card>

        {!isNameSet ? (
          <Card className="max-w-md mx-auto">
            <CardHeader>
              <CardTitle>加入项目</CardTitle>
              <p className="text-sm text-muted-foreground">
                输入你的名字和项目ID来开始协调时间
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <Input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="请输入你的名字"
                onKeyPress={(e) => e.key === 'Enter' && handleSetName()}
              />
              <Input
                value={projectId}
                onChange={(e) => setProjectId(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="请输入4位项目ID"
                maxLength={4}
                onKeyPress={(e) => e.key === 'Enter' && handleSetName()}
              />
              <Button onClick={handleSetName} className="w-full" disabled={!userName.trim() || !projectId.trim()}>
                开始选择时间
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ResizablePanelGroup direction="horizontal" className="min-h-[600px]">
            <ResizablePanel defaultSize={50} className="p-2">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>选择你的空闲时间</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    点击时间格子来选择或取消选择
                  </p>
                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-primary rounded"></div>
                      <span>已选择</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-muted rounded"></div>
                      <span>未选择</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] w-full">
                    <div className="grid grid-cols-8 gap-1 text-xs min-w-[600px]">
                      <div className="p-2 font-semibold sticky top-0 bg-background border-b">时间</div>
                      {weekDays.map(day => (
                        <div key={day} className="p-2 font-semibold text-center sticky top-0 bg-background border-b">
                          {day}
                        </div>
                      ))}
                      
                      {hours.map(hour => (
                        <React.Fragment key={hour}>
                          <div className="p-2 text-right font-medium border-r">
                            {hour}:00
                          </div>
                          {weekDays.map((_, dayIndex) => (
                            <button
                              key={`${dayIndex}-${hour}`}
                              onClick={() => toggleTimeSlot(dayIndex, hour)}
                              className={`p-2 border rounded text-center transition-colors text-xs hover:scale-105 ${
                                isSlotSelected(dayIndex, hour)
                                  ? 'bg-primary text-primary-foreground shadow-sm'
                                  : 'bg-muted hover:bg-muted/80'
                              }`}
                              title={`${weekDays[dayIndex]} ${hour}:00`}
                            >
                              ✓
                            </button>
                          ))}
                        </React.Fragment>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </ResizablePanel>
            
            <ResizableHandle withHandle />
            
            <ResizablePanel defaultSize={50} className="p-2">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle>共同空闲时间</CardTitle>
                  <p className="text-sm text-muted-foreground">
                    所有人都有空的时间段（绿色显示）
                  </p>
                  <div className="flex items-center gap-4 text-xs">
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-green-500 rounded"></div>
                      <span>所有人都有空</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-blue-100 rounded"></div>
                      <span>部分人有空</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="w-3 h-3 bg-muted rounded"></div>
                      <span>无人有空</span>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[500px] w-full">
                    <div className="grid grid-cols-8 gap-1 text-xs min-w-[600px]">
                      <div className="p-2 font-semibold sticky top-0 bg-background border-b">时间</div>
                      {weekDays.map(day => (
                        <div key={day} className="p-2 font-semibold text-center sticky top-0 bg-background border-b">
                          {day}
                        </div>
                      ))}
                      
                      {hours.map(hour => (
                        <React.Fragment key={hour}>
                          <div className="p-2 text-right font-medium border-r">
                            {hour}:00
                          </div>
                          {weekDays.map((_, dayIndex) => {
                            const userCount = getSlotUserCount(dayIndex, hour);
                            const isCommon = isSlotCommon(dayIndex, hour);
                            
                            return (
                              <div
                                key={`${dayIndex}-${hour}`}
                                className={`p-2 border rounded text-center transition-colors text-xs ${
                                  isCommon
                                    ? 'bg-green-500 text-white font-bold shadow-sm'
                                    : userCount > 0
                                    ? 'bg-blue-100 text-blue-800 font-medium'
                                    : 'bg-muted'
                                }`}
                                title={`${weekDays[dayIndex]} ${hour}:00 - ${userCount}人可用`}
                              >
                                {isCommon ? '✓' : userCount > 0 ? userCount : ''}
                              </div>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </ResizablePanel>
          </ResizablePanelGroup>
        )}

        {users.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <Card>
              <CardHeader>
                <CardTitle>当前参与者</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {users.map(user => (
                    <Badge key={user.userId} variant="outline">
                      {user.userName} ({user.availableSlots.length} 个时间段)
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader>
                <CardTitle>统计信息</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="text-sm">
                  <span className="font-medium">项目ID:</span> {projectId}
                </div>
                <div className="text-sm">
                  <span className="font-medium">参与人数:</span> {users.length} 人
                </div>
                <div className="text-sm">
                  <span className="font-medium">共同空闲时间:</span> {getCommonAvailability().length} 个小时
                </div>
                <div className="text-sm">
                  <span className="font-medium">我的空闲时间:</span> {myAvailability.length} 个小时
                </div>
                <Button 
                  onClick={handleClearProject} 
                  variant="destructive" 
                  size="sm" 
                  className="w-full mt-4"
                  disabled={users.length === 0}
                >
                  清空项目数据
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

import React from 'react';