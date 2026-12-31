1. 写代码尽量添加注释，用中文写注释。
2. 创建Goal.md，Todo.md，Done.md三个文件，并及时更新这些文件。
3. deepseek-harness 的本地仓库在 ~/deepseek-harness/。
4. cordis 的本地仓库在 ~/cordis/。
5. npm create cordis 创建的本地模板工程在 ~/cordis-app/, 该模板无法编译，看起来作者没有维护了，可以作为参考。
6. 不要使用 npm create cordis 创建工程。
7. 该工程的名字叫做cordis-app-mini-demo，目的是使用cordis框架创建一个最小的app框架，要能实现插件的完整的功能，包括插件的加载、卸载、启用、禁用。还要有插件市场，再自己做一个（或几个）简单的插件，既要有host端的，还要有client端的。使用“一切皆插件“的思想。
8. 用deepseek-harness作为参考模板，使用官方的cordis包，而不是deepseek自己维护的cordis包。目标工程过于臃肿，该工程可以参考他的思想，但一定要简洁，高效，易懂。先做cli版本的app，后续在做electron版本的app。
9. 由于Cordis API 尚不稳定，使用最新版的cordis，并随时关注其更新。
9. 使用pnpm作为包管理器。
10. 使用typescript作为开发语言。
11. 使用git作为版本控制工具。但是由我来提交和推送。
12. 使用vite作为前端的构建工具。
13. 如果某些功能可以使用cordis的官方组件代替，尽量使用官方组件。
