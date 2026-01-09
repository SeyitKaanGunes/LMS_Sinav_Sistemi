import { PrismaClient, Role, ContentType, QuestionType } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // Create users
  const passwordHash = await bcrypt.hash('Demo123!', 10);

  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@demo.com' },
    update: {},
    create: {
      email: 'superadmin@demo.com',
      name: 'Super Admin',
      passwordHash,
      role: Role.SUPER_ADMIN,
      emailVerified: true,
    },
  });
  console.log('Created super admin:', superAdmin.email);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@demo.com' },
    update: {},
    create: {
      email: 'admin@demo.com',
      name: 'Admin User',
      passwordHash,
      role: Role.ADMIN,
      emailVerified: true,
    },
  });
  console.log('Created admin:', admin.email);

  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@demo.com' },
    update: {},
    create: {
      email: 'instructor@demo.com',
      name: 'John Instructor',
      passwordHash,
      role: Role.INSTRUCTOR,
      emailVerified: true,
    },
  });
  console.log('Created instructor:', instructor.email);

  const student = await prisma.user.upsert({
    where: { email: 'student@demo.com' },
    update: {},
    create: {
      email: 'student@demo.com',
      name: 'Jane Student',
      passwordHash,
      role: Role.STUDENT,
      emailVerified: true,
    },
  });
  console.log('Created student:', student.email);

  const student2 = await prisma.user.upsert({
    where: { email: 'student2@demo.com' },
    update: {},
    create: {
      email: 'student2@demo.com',
      name: 'Bob Student',
      passwordHash,
      role: Role.STUDENT,
      emailVerified: true,
    },
  });
  console.log('Created student2:', student2.email);

  const assistant = await prisma.user.upsert({
    where: { email: 'assistant@demo.com' },
    update: {},
    create: {
      email: 'assistant@demo.com',
      name: 'Alice Assistant',
      passwordHash,
      role: Role.ASSISTANT,
      emailVerified: true,
    },
  });
  console.log('Created assistant:', assistant.email);

  const guest = await prisma.user.upsert({
    where: { email: 'guest@demo.com' },
    update: {},
    create: {
      email: 'guest@demo.com',
      name: 'Guest User',
      passwordHash,
      role: Role.GUEST,
      emailVerified: true,
    },
  });
  console.log('Created guest:', guest.email);

  // Create a course
  const course = await prisma.course.upsert({
    where: { id: 'demo-course-1' },
    update: {},
    create: {
      id: 'demo-course-1',
      title: 'Introduction to Web Development',
      description: 'Learn the fundamentals of web development including HTML, CSS, and JavaScript.',
      ownerId: instructor.id,
    },
  });
  console.log('Created course:', course.title);

  // Enroll students
  await prisma.enrollment.upsert({
    where: {
      courseId_userId: { courseId: course.id, userId: student.id },
    },
    update: {},
    create: {
      courseId: course.id,
      userId: student.id,
    },
  });

  await prisma.enrollment.upsert({
    where: {
      courseId_userId: { courseId: course.id, userId: student2.id },
    },
    update: {},
    create: {
      courseId: course.id,
      userId: student2.id,
    },
  });
  console.log('Enrolled students in course');

  // Create modules
  const module1 = await prisma.module.upsert({
    where: { id: 'demo-module-1' },
    update: {},
    create: {
      id: 'demo-module-1',
      courseId: course.id,
      title: 'Week 1: HTML Basics',
      order: 1,
    },
  });

  const module2 = await prisma.module.upsert({
    where: { id: 'demo-module-2' },
    update: {},
    create: {
      id: 'demo-module-2',
      courseId: course.id,
      title: 'Week 2: CSS Fundamentals',
      order: 2,
    },
  });

  const module3 = await prisma.module.upsert({
    where: { id: 'demo-module-3' },
    update: {},
    create: {
      id: 'demo-module-3',
      courseId: course.id,
      title: 'Week 3: JavaScript Introduction',
      order: 3,
    },
  });
  console.log('Created modules');

  // Create content
  await prisma.content.upsert({
    where: { id: 'demo-content-1' },
    update: {},
    create: {
      id: 'demo-content-1',
      moduleId: module1.id,
      type: ContentType.VIDEO,
      title: 'HTML Introduction Video',
      url: 'https://www.youtube.com/watch?v=qz0aGYrrlhU',
      order: 1,
    },
  });

  await prisma.content.upsert({
    where: { id: 'demo-content-2' },
    update: {},
    create: {
      id: 'demo-content-2',
      moduleId: module1.id,
      type: ContentType.PDF,
      title: 'HTML Cheat Sheet',
      url: 'https://htmlcheatsheet.com/HTML-Cheat-Sheet.pdf',
      order: 2,
    },
  });

  await prisma.content.upsert({
    where: { id: 'demo-content-3' },
    update: {},
    create: {
      id: 'demo-content-3',
      moduleId: module2.id,
      type: ContentType.VIDEO,
      title: 'CSS Crash Course',
      url: 'https://www.youtube.com/watch?v=yfoY53QXEnI',
      order: 1,
    },
  });
  console.log('Created content');

  // Create quizzes
  const quiz1 = await prisma.quiz.upsert({
    where: { id: 'demo-quiz-1' },
    update: {},
    create: {
      id: 'demo-quiz-1',
      moduleId: module1.id,
      title: 'HTML Basics Quiz',
      durationMinutes: 15,
      sebRequired: false,
    },
  });

  const quiz2 = await prisma.quiz.upsert({
    where: { id: 'demo-quiz-2' },
    update: {},
    create: {
      id: 'demo-quiz-2',
      moduleId: module3.id,
      title: 'JavaScript Final Exam',
      durationMinutes: 30,
      sebRequired: true,
      examKey: uuidv4(),
    },
  });
  console.log('Created quizzes');

  // Create questions for quiz 1
  await prisma.question.upsert({
    where: { id: 'demo-q1' },
    update: {},
    create: {
      id: 'demo-q1',
      quizId: quiz1.id,
      type: QuestionType.SINGLE_CHOICE,
      prompt: 'What does HTML stand for?',
      optionsJson: JSON.stringify([
        'Hyper Text Markup Language',
        'High Tech Modern Language',
        'Hyper Transfer Markup Language',
        'Home Tool Markup Language',
      ]),
      answerJson: JSON.stringify('Hyper Text Markup Language'),
      points: 10,
      order: 1,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q2' },
    update: {},
    create: {
      id: 'demo-q2',
      quizId: quiz1.id,
      type: QuestionType.TRUE_FALSE,
      prompt: 'HTML is a programming language.',
      optionsJson: null,
      answerJson: JSON.stringify(false),
      points: 10,
      order: 2,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q3' },
    update: {},
    create: {
      id: 'demo-q3',
      quizId: quiz1.id,
      type: QuestionType.MULTI_CHOICE,
      prompt: 'Which of the following are valid HTML tags?',
      optionsJson: JSON.stringify(['<div>', '<span>', '<container>', '<section>']),
      answerJson: JSON.stringify(['<div>', '<span>', '<section>']),
      points: 15,
      order: 3,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q4' },
    update: {},
    create: {
      id: 'demo-q4',
      quizId: quiz1.id,
      type: QuestionType.FILL_BLANK,
      prompt: 'The tag used to create a hyperlink in HTML is ___.',
      optionsJson: null,
      answerJson: JSON.stringify('<a>'),
      points: 10,
      order: 4,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q5' },
    update: {},
    create: {
      id: 'demo-q5',
      quizId: quiz1.id,
      type: QuestionType.SHORT_ANSWER,
      prompt: 'Explain the difference between block and inline elements in HTML.',
      optionsJson: null,
      answerJson: JSON.stringify('Block elements take full width, inline elements only take needed width.'),
      points: 15,
      order: 5,
    },
  });

  // Create questions for quiz 2 (SEB required)
  await prisma.question.upsert({
    where: { id: 'demo-q6' },
    update: {},
    create: {
      id: 'demo-q6',
      quizId: quiz2.id,
      type: QuestionType.SINGLE_CHOICE,
      prompt: 'Which keyword is used to declare a variable in modern JavaScript?',
      optionsJson: JSON.stringify(['var', 'let', 'variable', 'dim']),
      answerJson: JSON.stringify('let'),
      points: 10,
      order: 1,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q7' },
    update: {},
    create: {
      id: 'demo-q7',
      quizId: quiz2.id,
      type: QuestionType.TRUE_FALSE,
      prompt: 'JavaScript is the same as Java.',
      optionsJson: null,
      answerJson: JSON.stringify(false),
      points: 10,
      order: 2,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q8' },
    update: {},
    create: {
      id: 'demo-q8',
      quizId: quiz2.id,
      type: QuestionType.FILL_BLANK,
      prompt: 'To print something to the console in JavaScript, you use console.___().',
      optionsJson: null,
      answerJson: JSON.stringify('log'),
      points: 10,
      order: 3,
    },
  });

  // New question types: MATCHING, ORDERING, LONG_ANSWER
  await prisma.question.upsert({
    where: { id: 'demo-q9' },
    update: {},
    create: {
      id: 'demo-q9',
      quizId: quiz1.id,
      type: QuestionType.MATCHING,
      prompt: 'Match the HTML tags with their purposes:',
      optionsJson: JSON.stringify([
        '<h1>', '<p>', '<a>', '<img>',
        '---',
        'Heading', 'Paragraph', 'Hyperlink', 'Image'
      ]),
      answerJson: JSON.stringify({
        '<h1>': 'Heading',
        '<p>': 'Paragraph',
        '<a>': 'Hyperlink',
        '<img>': 'Image'
      }),
      points: 20,
      order: 6,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q10' },
    update: {},
    create: {
      id: 'demo-q10',
      quizId: quiz1.id,
      type: QuestionType.ORDERING,
      prompt: 'Put the following HTML document structure in correct order:',
      optionsJson: JSON.stringify([
        '<!DOCTYPE html>',
        '<html>',
        '<head>',
        '<body>'
      ]),
      answerJson: JSON.stringify([
        '<!DOCTYPE html>',
        '<html>',
        '<head>',
        '<body>'
      ]),
      points: 15,
      order: 7,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q11' },
    update: {},
    create: {
      id: 'demo-q11',
      quizId: quiz2.id,
      type: QuestionType.LONG_ANSWER,
      prompt: 'Explain how closures work in JavaScript and provide a practical example.',
      optionsJson: null,
      answerJson: JSON.stringify('A closure is the combination of a function bundled together with references to its surrounding state (lexical environment). In other words, a closure gives you access to an outer function\'s scope from an inner function.'),
      points: 25,
      order: 4,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q12' },
    update: {},
    create: {
      id: 'demo-q12',
      quizId: quiz2.id,
      type: QuestionType.MATCHING,
      prompt: 'Match the JavaScript array methods with their descriptions:',
      optionsJson: JSON.stringify([
        'map()', 'filter()', 'reduce()', 'forEach()',
        '---',
        'Transform each element', 'Select elements by condition', 'Accumulate into single value', 'Execute for each element'
      ]),
      answerJson: JSON.stringify({
        'map()': 'Transform each element',
        'filter()': 'Select elements by condition',
        'reduce()': 'Accumulate into single value',
        'forEach()': 'Execute for each element'
      }),
      points: 20,
      order: 5,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-q13' },
    update: {},
    create: {
      id: 'demo-q13',
      quizId: quiz2.id,
      type: QuestionType.ORDERING,
      prompt: 'Order the JavaScript event loop phases correctly:',
      optionsJson: JSON.stringify([
        'Call Stack',
        'Web APIs',
        'Callback Queue',
        'Event Loop'
      ]),
      answerJson: JSON.stringify([
        'Call Stack',
        'Web APIs',
        'Callback Queue',
        'Event Loop'
      ]),
      points: 15,
      order: 6,
    },
  });

  console.log('Created questions (including MATCHING, ORDERING, LONG_ANSWER types)');

  // Create a template course for demonstration
  const templateCourse = await prisma.course.upsert({
    where: { id: 'demo-template-1' },
    update: {},
    create: {
      id: 'demo-template-1',
      title: 'Basic Web Development Template',
      description: 'A pre-built course template with modules and quizzes ready to customize.',
      ownerId: admin.id,
      isTemplate: true,
    },
  });

  const templateModule = await prisma.module.upsert({
    where: { id: 'demo-template-module-1' },
    update: {},
    create: {
      id: 'demo-template-module-1',
      courseId: templateCourse.id,
      title: 'Getting Started',
      order: 1,
    },
  });

  await prisma.content.upsert({
    where: { id: 'demo-template-content-1' },
    update: {},
    create: {
      id: 'demo-template-content-1',
      moduleId: templateModule.id,
      type: ContentType.VIDEO,
      title: 'Welcome Video',
      url: 'https://www.youtube.com/watch?v=example',
      order: 1,
    },
  });

  const templateQuiz = await prisma.quiz.upsert({
    where: { id: 'demo-template-quiz-1' },
    update: {},
    create: {
      id: 'demo-template-quiz-1',
      moduleId: templateModule.id,
      title: 'Pre-Assessment Quiz',
      durationMinutes: 10,
      sebRequired: false,
    },
  });

  await prisma.question.upsert({
    where: { id: 'demo-template-q1' },
    update: {},
    create: {
      id: 'demo-template-q1',
      quizId: templateQuiz.id,
      type: QuestionType.SINGLE_CHOICE,
      prompt: 'Sample question - customize this',
      optionsJson: JSON.stringify(['Option A', 'Option B', 'Option C', 'Option D']),
      answerJson: JSON.stringify('Option A'),
      points: 10,
      order: 1,
    },
  });
  console.log('Created template course:', templateCourse.title);

  // Create some audit logs
  await prisma.auditLog.create({
    data: {
      userId: instructor.id,
      action: 'COURSE_CREATED',
      resource: 'Course',
      resourceId: course.id,
      details: { courseId: course.id, title: course.title },
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: student.id,
      action: 'USER_LOGIN',
      resource: 'User',
      resourceId: student.id,
      details: { email: student.email },
    },
  });
  console.log('Created audit logs');

  // Enroll assistant and guest in course
  await prisma.enrollment.upsert({
    where: {
      courseId_userId: { courseId: course.id, userId: assistant.id },
    },
    update: {},
    create: {
      courseId: course.id,
      userId: assistant.id,
    },
  });

  await prisma.enrollment.upsert({
    where: {
      courseId_userId: { courseId: course.id, userId: guest.id },
    },
    update: {},
    create: {
      courseId: course.id,
      userId: guest.id,
    },
  });
  console.log('Enrolled assistant and guest in course');

  // ==================== QUESTION BANK ====================
  const questionBank = await prisma.questionBank.upsert({
    where: { id: 'demo-question-bank-1' },
    update: {},
    create: {
      id: 'demo-question-bank-1',
      courseId: course.id,
      name: 'Web Development Soru Havuzu',
      description: 'HTML, CSS ve JavaScript ile ilgili sorular',
    },
  });

  // Create bank questions
  await prisma.bankQuestion.upsert({
    where: { id: 'demo-bank-q1' },
    update: {},
    create: {
      id: 'demo-bank-q1',
      bankId: questionBank.id,
      type: QuestionType.SINGLE_CHOICE,
      prompt: 'CSS\'de bir elementi ortalamak için hangi property kullanılır?',
      optionsJson: JSON.stringify(['text-align: center', 'margin: auto', 'align: center', 'center: true']),
      answerJson: JSON.stringify('margin: auto'),
      points: 10,
      difficulty: 'EASY',
    },
  });

  await prisma.bankQuestion.upsert({
    where: { id: 'demo-bank-q2' },
    update: {},
    create: {
      id: 'demo-bank-q2',
      bankId: questionBank.id,
      type: QuestionType.MULTI_CHOICE,
      prompt: 'JavaScript\'de değişken tanımlamak için hangi keywordler kullanılabilir?',
      optionsJson: JSON.stringify(['var', 'let', 'const', 'define', 'variable']),
      answerJson: JSON.stringify(['var', 'let', 'const']),
      points: 15,
      difficulty: 'MEDIUM',
    },
  });

  await prisma.bankQuestion.upsert({
    where: { id: 'demo-bank-q3' },
    update: {},
    create: {
      id: 'demo-bank-q3',
      bankId: questionBank.id,
      type: QuestionType.TRUE_FALSE,
      prompt: 'HTML5\'te <article> semantic bir elementtir.',
      optionsJson: null,
      answerJson: JSON.stringify(true),
      points: 5,
      difficulty: 'EASY',
    },
  });

  await prisma.bankQuestion.upsert({
    where: { id: 'demo-bank-q4' },
    update: {},
    create: {
      id: 'demo-bank-q4',
      bankId: questionBank.id,
      type: QuestionType.LONG_ANSWER,
      prompt: 'Responsive web tasarımın önemini ve temel prensiplerini açıklayın.',
      optionsJson: null,
      answerJson: JSON.stringify('Responsive tasarım, web sitelerinin farklı ekran boyutlarına uyum sağlamasını sağlar. Temel prensipler: fluid grids, flexible images, media queries.'),
      points: 25,
      difficulty: 'HARD',
    },
  });
  console.log('Created question bank with questions');

  // ==================== RUBRIC ====================
  const rubric = await prisma.rubric.upsert({
    where: { id: 'demo-rubric-1' },
    update: {},
    create: {
      id: 'demo-rubric-1',
      courseId: course.id,
      name: 'Proje Değerlendirme Rubriği',
      description: 'Web geliştirme projelerini değerlendirmek için kullanılır',
    },
  });

  // Create rubric criteria
  const criterion1 = await prisma.rubricCriterion.upsert({
    where: { id: 'demo-criterion-1' },
    update: {},
    create: {
      id: 'demo-criterion-1',
      rubricId: rubric.id,
      title: 'Kod Kalitesi',
      description: 'Kodun okunabilirliği, organizasyonu ve best practices uyumu',
      weight: 1.5,
      order: 1,
    },
  });

  const criterion2 = await prisma.rubricCriterion.upsert({
    where: { id: 'demo-criterion-2' },
    update: {},
    create: {
      id: 'demo-criterion-2',
      rubricId: rubric.id,
      title: 'Fonksiyonellik',
      description: 'Projenin çalışır durumda olması ve gereksinimleri karşılaması',
      weight: 2,
      order: 2,
    },
  });

  const criterion3 = await prisma.rubricCriterion.upsert({
    where: { id: 'demo-criterion-3' },
    update: {},
    create: {
      id: 'demo-criterion-3',
      rubricId: rubric.id,
      title: 'Tasarım/UI',
      description: 'Kullanıcı arayüzünün görsel kalitesi ve kullanılabilirliği',
      weight: 1,
      order: 3,
    },
  });

  // Create rubric levels for each criterion
  const levels = [
    { label: 'Yetersiz', points: 0, description: 'Beklentilerin çok altında' },
    { label: 'Geliştirilmeli', points: 1, description: 'Temel beklentilerin altında' },
    { label: 'İyi', points: 2, description: 'Beklentileri karşılıyor' },
    { label: 'Mükemmel', points: 3, description: 'Beklentilerin üzerinde' },
  ];

  for (const criterion of [criterion1, criterion2, criterion3]) {
    for (let i = 0; i < levels.length; i++) {
      await prisma.rubricLevel.upsert({
        where: { id: `demo-level-${criterion.id}-${i}` },
        update: {},
        create: {
          id: `demo-level-${criterion.id}-${i}`,
          criterionId: criterion.id,
          label: levels[i].label,
          points: levels[i].points,
          description: levels[i].description,
          order: i,
        },
      });
    }
  }
  console.log('Created rubric with criteria and levels');

  // ==================== LIVE SESSION ====================
  const liveSession = await prisma.liveSession.upsert({
    where: { id: 'demo-live-session-1' },
    update: {},
    create: {
      id: 'demo-live-session-1',
      courseId: course.id,
      title: 'JavaScript Canlı Ders',
      description: 'JavaScript temelleri ve pratik uygulamalar üzerine canlı ders',
      roomId: 'demo-room-' + uuidv4().substring(0, 8),
      hostId: instructor.id,
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      status: 'SCHEDULED',
      maxParticipants: 50,
    },
  });
  console.log('Created live session:', liveSession.title);

  // ==================== CALENDAR EVENT ====================
  await prisma.calendarEvent.upsert({
    where: { id: 'demo-calendar-event-1' },
    update: {},
    create: {
      id: 'demo-calendar-event-1',
      userId: student.id,
      eventType: 'QUIZ_DEADLINE',
      entityId: quiz1.id,
      title: 'HTML Basics Quiz Son Tarih',
      description: 'HTML Basics Quiz için son gönderim tarihi',
      startTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 1 week from now
      endTime: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000), // +1 hour
      reminderMinutes: 60,
    },
  });

  await prisma.calendarEvent.upsert({
    where: { id: 'demo-calendar-event-2' },
    update: {},
    create: {
      id: 'demo-calendar-event-2',
      userId: student.id,
      eventType: 'LIVE_SESSION',
      entityId: liveSession.id,
      title: 'JavaScript Canlı Ders',
      description: 'JavaScript temelleri üzerine canlı ders',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000), // +2 hours
      reminderMinutes: 30,
    },
  });
  console.log('Created calendar events');

  // ==================== MOBILE DEBUG QUIZ ====================
  const debugQuiz = await prisma.quiz.upsert({
    where: { id: 'mobile-debug-quiz' },
    update: {},
    create: {
      id: 'mobile-debug-quiz',
      moduleId: 'demo-module-1', // Ensure this module exists or use one from seed
      title: 'Mobile Debug Quiz',
      durationMinutes: 60,
      sebRequired: false,
      shuffleQuestions: false,
      shuffleOptions: false, // Critical for Matching!
    }
  });

  // Matching Question
  await prisma.question.upsert({
    where: { id: 'debug-q-matching' },
    update: {},
    create: {
      id: 'debug-q-matching',
      quizId: debugQuiz.id,
      type: QuestionType.MATCHING,
      prompt: 'Mobile Matching Test: Match the colors.',
      optionsJson: JSON.stringify([
        'Red', 'Blue', 'Green',
        '---',
        'Kirmizi', 'Mavi', 'Yesil'
      ]),
      answerJson: JSON.stringify({
        'Red': 'Kirmizi',
        'Blue': 'Mavi',
        'Green': 'Yesil'
      }),
      points: 20,
      order: 1
    }
  });

  // Hotspot Question (with online image)
  await prisma.question.upsert({
    where: { id: 'debug-q-hotspot' },
    update: {},
    create: {
      id: 'debug-q-hotspot',
      quizId: debugQuiz.id,
      type: QuestionType.HOTSPOT,
      prompt: 'Mobile Hotspot Test: Click on the cat.',
      optionsJson: null,
      answerJson: JSON.stringify({
        imageUrl: 'https://placehold.co/600x400/png?text=CAT',
        hotspots: [{ x: 50, y: 50, radius: 20 }]
      }),
      points: 20,
      order: 2
    }
  });

  // File Upload
  await prisma.question.upsert({
    where: { id: 'debug-q-upload' },
    update: {},
    create: {
      id: 'debug-q-upload',
      quizId: debugQuiz.id,
      type: QuestionType.FILE_UPLOAD,
      prompt: 'Mobile Upload Test: Upload a file.',
      optionsJson: null,
      answerJson: JSON.stringify({}),
      points: 20,
      order: 3
    }
  });

  console.log('Created Mobile Debug Quiz');

  console.log('\n========================================');
  console.log('Seed completed successfully!');
  console.log('========================================');
  console.log('\nTest Users:');
  console.log('  Super Admin: superadmin@demo.com / Demo123!');
  console.log('  Admin:       admin@demo.com / Demo123!');
  console.log('  Instructor:  instructor@demo.com / Demo123!');
  console.log('  Assistant:   assistant@demo.com / Demo123!');
  console.log('  Student:     student@demo.com / Demo123!');
  console.log('  Student 2:   student2@demo.com / Demo123!');
  console.log('  Guest:       guest@demo.com / Demo123!');
  console.log('========================================\n');
}

main()
  .catch((e) => {
    console.error('Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
