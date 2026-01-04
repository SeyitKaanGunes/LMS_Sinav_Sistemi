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
      metaJson: JSON.stringify({ courseId: course.id, title: course.title }),
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: student.id,
      action: 'USER_LOGIN',
      metaJson: JSON.stringify({ email: student.email }),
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
