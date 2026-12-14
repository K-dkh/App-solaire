package fr.appsolaire.api.config

import fr.appsolaire.api.repository.UtilisateurRepository
import fr.appsolaire.api.service.JwtService
import jakarta.servlet.FilterChain
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken
import org.springframework.security.core.authority.SimpleGrantedAuthority
import org.springframework.security.core.context.SecurityContextHolder
import org.springframework.stereotype.Component
import org.springframework.web.filter.OncePerRequestFilter

@Component
class JwtAuthFilter(
    private val jwtService: JwtService,
    private val utilisateurRepository: UtilisateurRepository
) : OncePerRequestFilter() {

    override fun doFilterInternal(
        request: HttpServletRequest,
        response: HttpServletResponse,
        filterChain: FilterChain
    ) {
        val header = request.getHeader("Authorization")
        if (header != null && header.startsWith("Bearer ")) {
            try {
                val claims = jwtService.lireToken(header.removePrefix("Bearer ").trim())
                val userId = claims.subject.toLong()
                // L'utilisateur et son rôle viennent de la base : un compte supprimé (FCT-05)
                // n'est plus authentifié, et un changement de rôle (FCT-52) est immédiat.
                val utilisateur = utilisateurRepository.findById(userId).orElse(null)
                if (utilisateur != null) {
                    SecurityContextHolder.getContext().authentication = UsernamePasswordAuthenticationToken(
                        userId,
                        null,
                        listOf(SimpleGrantedAuthority("ROLE_${utilisateur.role}"))
                    )
                } else {
                    SecurityContextHolder.clearContext()
                }
            } catch (e: Exception) {
                SecurityContextHolder.clearContext()
            }
        }
        filterChain.doFilter(request, response)
    }
}